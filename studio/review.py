"""Listen to every take and choose. python studio/review.py, then open http://127.0.0.1:8765
Approve puts the clip in the game. Redo asks record.py for new takes next time it runs."""
import json
import re
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from record import LANGUAGES, OUT, ROOT, STORY, append, current_takes, language_of, load, script, verdict
from sounds import level, read_wav, to_mp3

AUDIO = ROOT / "web" / "public" / "audio"
PORT = 8765

def story_and_takes():
    voices = json.loads((STORY / "voices.json").read_text("utf-8"))
    takes = load(OUT / "takes.jsonl")
    return [(line, current_takes(line, voices[line["role"]], takes)) for line in script(STORY)]

def page_data():
    reviews, rows = load(OUT / "reviews.jsonl"), []
    for line, takes in story_and_takes():
        if not takes:
            continue
        last = verdict(line, takes, reviews)
        rows.append({"id": line["id"], "scene": line["scene"], "text": line["text"], "en": line["en"],
                     "language": LANGUAGES[language_of(line["id"])].name,
                     "last": last and {k: last[k] for k in ("take", "action", "feeling")},
                     # The computer's opinion stays hidden until he has given his, so it can't sway him.
                     "takes": [{"take": t["take"], **({"problems": t["problems"], "heard": t["heard"]} if last else {})}
                               for t in takes]})
    return rows

def decide(choice):
    line_id, number, action, feeling = (choice.get(k) for k in ("line", "take", "action", "feeling"))
    takes = next((takes for line, takes in story_and_takes() if line["id"] == line_id), [])
    take = next((t for t in takes if t["take"] == number), None)
    if not take or action not in ("approve", "redo") or feeling not in (1, 2, 3, 4, 5):
        raise ValueError("Choose a take and a score from 1 to 5.")
    clip = AUDIO / f"{line_id}.mp3"
    if action == "approve":
        samples, rate = read_wav(OUT / "takes" / f"{line_id}_{number}.wav")
        AUDIO.mkdir(parents=True, exist_ok=True)
        clip.write_bytes(to_mp3(level(samples, rate), rate))
    else:
        clip.unlink(missing_ok=True)
    append(OUT / "reviews.jsonl", {"line": line_id, "take": number, "action": action, "feeling": feeling,
                                   "newest": max(t["take"] for t in takes), "problems": take["problems"]})

PAGE = """<!doctype html><html lang="en"><meta charset="utf-8"><title>Maun takes</title>
<style>
body{background:#111;color:#eee;font:16px/1.5 system-ui;max-width:760px;margin:32px auto;padding:0 16px}
section{border-top:1px solid #444;padding:16px 0}section.approve{opacity:.55}
.hi{font-size:22px}.dim{color:#aaa}.take{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0}
button,select{font:inherit;padding:4px 12px}audio{height:36px}
</style><h1>Takes</h1><p id="count" class="dim"></p><main></main><script>
const main=document.querySelector("main"),make=(tag,text,cls)=>{const e=document.createElement(tag);e.textContent=text??"";if(cls)e.className=cls;return e};
async function show(){
  const rows=await(await fetch("/data")).json();
  const approved=r=>r.last?.action==="approve";
  rows.sort((a,b)=>approved(a)-approved(b)); // what still needs his ears comes first
  document.querySelector("#count").textContent=rows.filter(r=>!approved(r)).length+" lines still to approve, "+rows.filter(approved).length+" done. Score how right the feeling is, from 1 to 5, then approve or redo.";
  let group="";
  main.replaceChildren(...rows.flatMap(r=>{
    const title=r.language+(approved(r)?", approved":", to approve"),heading=title===group?[]:[make("h2",title)];group=title;
    const s=make("section","",r.last?.action);
    s.append(make("div",r.scene+" / "+r.id+(r.last?"  "+(r.last.action==="approve"?"Approved take ":"Redo asked at take ")+r.last.take:""),"dim"),make("div",r.text,"hi"),make("div",r.en,"dim"));
    for(const t of r.takes){
      const d=make("div","","take"),a=make("audio"),f=make("select"),note=make("span","","dim");
      a.controls=true;a.preload="none";a.src=`/wav/${r.id}_${t.take}.wav`;
      f.setAttribute("aria-label","Right feeling, 1 to 5");f.append(new Option("Feeling?",""));for(let i=1;i<6;i++)f.append(new Option(i,i));
      if(r.last?.take===t.take)f.value=r.last.feeling;
      d.append(make("span","Take "+t.take),a,f);
      for(const action of["approve","redo"]){const b=make("button",action==="approve"?"Approve":"Redo");b.onclick=async()=>{
        const reply=await fetch("/decide",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({line:r.id,take:t.take,action,feeling:+f.value})});
        if(reply.ok)show();else note.textContent=await reply.text()};d.append(b)}
      if(t.problems)note.textContent="Automatic check: "+(t.problems.join(", ")||"clean")+". Heard: "+(t.heard??"nothing");
      d.append(note);s.append(d)}
    return [...heading,s]}))}
show()</script></html>"""

class Handler(BaseHTTPRequestHandler):
    def reply(self, status, body, kind="text/plain; charset=utf-8"):
        body = body if isinstance(body, bytes) else body.encode()
        self.send_response(status)
        self.send_header("content-type", kind)
        self.send_header("content-length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        wav = re.fullmatch(r"/wav/([a-z0-9_]+\.wav)", self.path)
        if self.path == "/":
            self.reply(200, PAGE, "text/html; charset=utf-8")
        elif self.path == "/data":
            self.reply(200, json.dumps(page_data(), ensure_ascii=False), "application/json")
        elif wav and (OUT / "takes" / wav[1]).exists():
            self.reply(200, (OUT / "takes" / wav[1]).read_bytes(), "audio/wav")
        else:
            self.reply(404, "Not found")

    def do_POST(self):
        # Browsers won't let other sites send JSON here, so this keeps strange pages from approving clips.
        if self.path != "/decide" or self.headers.get("content-type") != "application/json":
            return self.reply(404, "Not found")
        try:
            decide(json.loads(self.rfile.read(int(self.headers.get("content-length", 0)))))
            self.reply(200, "Saved")
        except ValueError as e:
            self.reply(400, str(e))

    def log_message(self, *_):
        pass

if __name__ == "__main__":
    print(f"Open http://127.0.0.1:{PORT}  (press Control-C to stop)")
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
