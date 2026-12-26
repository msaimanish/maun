"""A second, shorter listen. python studio/relisten.py, then open http://127.0.0.1:8768
rate.py hid the tags, so a good rating there doesn't show that he heard the laugh. This asks him directly,
then asks what was wrong with each clip he rated 3 or lower."""
import json
import re
from http.server import ThreadingHTTPServer
import matrix
import rate
from checks import strip_tags
from record import OUT, append, load
from review import Handler

PORT = 8768
LOW = 3
SOUNDS = {"LAUGH": "Do you hear a laugh?", "CRY": "Do you hear crying or sobbing?", "SIGH": "Do you hear a sigh?",
          "COUGH": "Do you hear a cough?", "whisper": "Is it whispered?"}

def questions():
    clips = rate.ballot()
    ratings = {matrix.key(r): r["feeling"] for r in load(OUT / "ratings.jsonl")}
    asked = [{"kind": "sound", "clip": c, "ask": ask} for tag, ask in SOUNDS.items() for c in clips if c["tag"] == tag]
    return asked + [{"kind": "note", "clip": c, "ask": f"You rated this {ratings[matrix.key(c)]}. What sounds wrong?"}
                    for c in clips if ratings.get(matrix.key(c), 5) <= LOW]

def page_data():
    answers = {(r["kind"], matrix.key(r)): r["answer"] for r in load(OUT / "heard.jsonl")}
    return [{"kind": q["kind"], "ask": q["ask"], "text": strip_tags(q["clip"]["text"]),
             "answer": answers.get((q["kind"], matrix.key(q["clip"])))} for q in questions()]

def save_answer(choice):
    asked, n, answer = questions(), choice.get("n"), str(choice.get("answer") or "").strip()[:300]
    if type(n) is not int or not 0 <= n < len(asked) or not answer:
        raise ValueError("Give an answer.")
    q = asked[n]
    if q["kind"] == "sound" and answer not in ("yes", "no"):
        raise ValueError("Answer yes or no.")
    clip = {k: q["clip"][k] for k in ("tag", "lang", "voice", "take", "text")}
    append(OUT / "heard.jsonl", {"kind": q["kind"], **clip, "answer": answer})

PAGE = """<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Listening test</title><style>
body{margin:0;min-height:100vh;display:grid;place-content:center;justify-items:center;text-align:center;background:#03060b;color:#f6efe2;font:18px/1.5 Georgia,"Kohinoor Devanagari",serif;padding:24px;box-sizing:border-box}
#words{font-size:24px;margin:20px 0 4px;color:#cfc4b0}#ask{font-size:clamp(28px,5vw,42px);margin:0 0 20px}
button,input{font:inherit;color:inherit;background:none;border:1px solid #f6b04e;border-radius:6px;padding:8px 18px}button{cursor:pointer}
#yesno{display:flex;gap:12px}#yesno button{font-size:26px;width:120px}[hidden]{display:none!important}
#note{display:flex;gap:10px}#note input{width:min(420px,60vw)}
button:hover:enabled,button[aria-pressed=true]{background:#f6b04e;color:#000}button:disabled{opacity:.4;cursor:default}
:focus-visible{outline:3px solid #fff;outline-offset:3px}.nav{display:flex;gap:10px;margin-top:28px}
progress{width:min(360px,80vw);accent-color:#f6b04e}p{margin:6px 0}
</style>
<p id="count" role="status"></p><progress max="1" value="0"></progress><p id="words"></p><h1 id="ask"></h1>
<div id="yesno"><button data-a="yes">Yes</button><button data-a="no">No</button></div>
<form id="note"><input id="why" maxlength="300" aria-labelledby="ask" placeholder="For example: too cheerful"><button>Save</button></form>
<div class="nav"><button id="back">Back</button><button id="again">Play again</button><button id="next">Next</button></div>
<p id="keys"></p><audio id="clip"></audio><script>
const $=id=>document.getElementById(id),audio=$("clip");let all=[],n=0,busy=false;
const play=()=>{audio.currentTime=0;audio.play().catch(()=>{$("keys").textContent="Press Play again to hear it"})};
function count(){const done=all.filter(q=>q.answer).length;
  $("count").textContent=done===all.length?"All "+done+" answered. Thank you! You can close this page.":"Question "+(n+1)+" of "+all.length+", "+done+" answered";
  document.querySelector("progress").value=done/all.length}
function show(){const q=all[n],sound=q.kind==="sound";count();
  $("ask").textContent=q.ask;$("words").textContent=q.text;$("yesno").hidden=!sound;$("note").hidden=sound;
  $("keys").textContent=sound?"Keys: Y or N to answer, space to play again, arrows to move.":"A few words are enough. Press Enter to save.";
  document.querySelectorAll("#yesno button").forEach(b=>b.setAttribute("aria-pressed",q.answer===b.dataset.a));
  $("back").disabled=n===0;$("next").disabled=n===all.length-1;
  audio.src="/clip/"+n;play();if(!sound){$("why").value=q.answer||"";$("why").focus()}}
const move=by=>{if(all[n+by]){n+=by;show()}};
async function answer(text){
  if(busy||!text.trim())return;busy=true;
  const reply=await fetch("/answer",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({n,answer:text})}).catch(()=>null);
  busy=false;
  if(!reply?.ok){$("count").textContent="That wasn't saved. Is the Python program still running?";return}
  all[n].answer=text.trim();
  const later=all.findIndex((q,i)=>i>n&&!q.answer),any=all.findIndex(q=>!q.answer);
  if(later<0&&any<0){audio.pause();count();return}
  n=later<0?any:later;show()}
document.querySelectorAll("#yesno button").forEach(b=>b.onclick=()=>answer(b.dataset.a));
$("note").onsubmit=e=>{e.preventDefault();answer($("why").value)};
$("again").onclick=play;$("back").onclick=()=>move(-1);$("next").onclick=()=>move(1);
addEventListener("keydown",e=>{
  if(e.metaKey||e.ctrlKey||e.altKey||e.repeat||e.target===$("why"))return;
  const k=e.key.toLowerCase(),sound=all[n]?.kind==="sound";
  if(sound&&k==="y")answer("yes");else if(sound&&k==="n")answer("no");
  else if(k==="arrowleft")move(-1);else if(k==="arrowright")move(1);
  else if(k===" "){e.preventDefault();play()}});
fetch("/data").then(r=>r.json()).then(d=>{all=d;n=Math.max(0,d.findIndex(q=>!q.answer));show()});
</script></html>"""

def clip_bytes(n):
    asked = questions()
    return matrix.wav_path(asked[n]["clip"]).read_bytes() if n < len(asked) else None

class SecondListen(Handler):
    """The page and its answers. blind.py uses the same page with other questions."""
    data, save, clip = staticmethod(page_data), staticmethod(save_answer), staticmethod(clip_bytes)

    def do_GET(self):
        clip = re.fullmatch(r"/clip/(\d{1,3})", self.path)
        if self.path == "/":
            self.reply(200, PAGE, "text/html; charset=utf-8")
        elif self.path == "/data":
            self.reply(200, json.dumps(self.data(), ensure_ascii=False), "application/json")
        elif clip and (sound := self.clip(int(clip[1]))):
            self.reply(200, sound, "audio/wav")
        else:
            self.reply(404, "Not found")

    def do_POST(self):
        # Browsers won't let other sites send JSON here, so this keeps strange pages from answering for him.
        if self.path != "/answer" or self.headers.get("content-type") != "application/json":
            return self.reply(404, "Not found")
        try:
            self.save(json.loads(self.rfile.read(int(self.headers.get("content-length", 0)))))
            self.reply(200, "Saved")
        except ValueError as e:
            self.reply(400, str(e))

if __name__ == "__main__":
    print(f"Open http://127.0.0.1:{PORT}  (press Control-C to stop)")
    ThreadingHTTPServer(("127.0.0.1", PORT), SecondListen).serve_forever()
