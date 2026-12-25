"""Rate the voice test by ear, without seeing which tag was used. python studio/rate.py, then open http://127.0.0.1:8766
Rates one take of every tag, voice and language: 88 clips. Stop whenever you like, because each rating is saved."""
import json
import random
import re
from http.server import ThreadingHTTPServer
import matrix
from checks import strip_tags
from record import OUT, STORY, append, load
from review import Handler

PORT = 8766

def ballot():
    """The first take of every combination, always in the same mixed order."""
    made = matrix.latest()
    combinations = matrix.plan(json.loads((STORY / "matrix.json").read_text("utf-8")), takes=1)
    random.Random(29).shuffle(combinations)
    clips = []
    for c in combinations:
        takes = (made.get(matrix.key({**c, "take": n})) for n in (1, 2, 3))
        clips += [t for t in takes if t][:1]  # a later take stands in only if the first couldn't be made
    return clips

def page_data():
    """Only the words and his own rating, because anything else could sway him."""
    ratings = {matrix.key(r): r["feeling"] for r in load(OUT / "ratings.jsonl")}
    return [{"text": strip_tags(c["text"]), "feeling": ratings.get(matrix.key(c))} for c in ballot()]

def save_rating(choice):
    clips, n, feeling = ballot(), choice.get("n"), choice.get("feeling")
    if type(n) is not int or not 0 <= n < len(clips) or feeling not in (1, 2, 3, 4, 5):
        raise ValueError("Choose a score from 1 to 5.")
    clip = {k: clips[n][k] for k in ("tag", "lang", "voice", "take", "text")}
    append(OUT / "ratings.jsonl", {**clip, "feeling": feeling})

PAGE = """<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Rate the voice test</title><style>
body{margin:0;min-height:100vh;display:grid;place-content:center;justify-items:center;text-align:center;background:#03060b;color:#f6efe2;font:18px/1.5 Georgia,"Kohinoor Devanagari",serif;padding:24px;box-sizing:border-box}
#words{font-size:clamp(28px,5vw,46px);line-height:1.4;max-width:20em;min-height:2.8em;display:grid;place-content:center;margin:24px 0}
#scores{display:flex;gap:10px;margin:16px 0 6px}
button{font:inherit;color:inherit;background:none;border:1px solid #f6b04e;border-radius:6px;padding:8px 18px;cursor:pointer}
#scores button{font-size:26px;width:64px;height:64px;padding:0}
button:hover:enabled,button[aria-pressed=true]{background:#f6b04e;color:#000}button:disabled{opacity:.4;cursor:default}
button:focus-visible{outline:3px solid #fff;outline-offset:3px}
.ends{display:flex;justify-content:space-between;width:360px}.nav{display:flex;gap:10px;margin-top:28px}
progress{width:min(360px,80vw);accent-color:#f6b04e}p{margin:6px 0}
</style>
<p id="count" role="status"></p><progress max="1" value="0"></progress>
<div id="words"></div>
<p>How right is the feeling in the voice, for these words?</p>
<div id="scores"></div><div class="ends"><span>Wrong</span><span>Exactly right</span></div>
<div class="nav"><button id="back">Back</button><button id="again">Play again</button><button id="next">Next</button></div>
<p>Keys: 1 to 5 to rate, space to play again, arrows to move.</p>
<audio id="clip"></audio><script>
const $=id=>document.getElementById(id),audio=$("clip");let clips=[],n=0,busy=false;
const play=()=>{audio.currentTime=0;audio.play().catch(()=>{$("words").textContent="Press Play again to start"})};
for(let i=1;i<6;i++){const b=document.createElement("button");b.textContent=i;b.onclick=()=>rate(i);$("scores").append(b)}
function show(){
  const c=clips[n],done=clips.filter(c=>c.feeling).length;
  $("count").textContent=done===clips.length?"All "+done+" rated. Thank you! You can close this page.":"Clip "+(n+1)+" of "+clips.length+", "+done+" rated";
  document.querySelector("progress").value=done/clips.length;
  $("words").textContent=c.text;$("words").lang=/[\\u0900-\\u097f]/.test(c.text)?"hi":"en";
  [...$("scores").children].forEach((b,i)=>b.setAttribute("aria-pressed",c.feeling===i+1));
  $("back").disabled=n===0;$("next").disabled=n===clips.length-1;
  audio.src="/clip/"+n;play()}
const move=by=>{if(clips[n+by]){n+=by;show()}};
async function rate(feeling){
  if(busy||!clips.length)return;busy=true;
  const reply=await fetch("/rate",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({n,feeling})}).catch(()=>null);
  busy=false;
  if(!reply?.ok){$("count").textContent="That wasn't saved. Is rate.py still running?";return}
  clips[n].feeling=feeling;
  const next=clips.findIndex((c,i)=>i>n&&!c.feeling),any=clips.findIndex(c=>!c.feeling);
  if(next>=0)n=next;else if(any>=0)n=any;else return audio.pause(),done();
  show()}
function done(){$("count").textContent="All "+clips.length+" rated. Thank you! You can close this page.";document.querySelector("progress").value=1;
  [...$("scores").children].forEach((b,i)=>b.setAttribute("aria-pressed",clips[n].feeling===i+1))}
$("again").onclick=()=>{$("words").textContent=clips[n].text;play()};$("back").onclick=()=>move(-1);$("next").onclick=()=>move(1);
addEventListener("keydown",e=>{
  if(e.metaKey||e.ctrlKey||e.altKey||e.repeat)return;
  if(e.key>="1"&&e.key<="5")rate(+e.key);
  else if(e.key==="ArrowLeft")move(-1);else if(e.key==="ArrowRight")move(1);
  else if(e.key===" "){e.preventDefault();$("again").click()}});
fetch("/data").then(r=>r.json()).then(d=>{clips=d;n=Math.max(0,d.findIndex(c=>!c.feeling));show()});
</script></html>"""

class Ratings(Handler):
    def do_GET(self):
        clip = re.fullmatch(r"/clip/(\d{1,2})", self.path)
        if self.path == "/":
            self.reply(200, PAGE, "text/html; charset=utf-8")
        elif self.path == "/data":
            self.reply(200, json.dumps(page_data(), ensure_ascii=False), "application/json")
        elif clip and int(clip[1]) < len(ballot()):
            self.reply(200, matrix.wav_path(ballot()[int(clip[1])]).read_bytes(), "audio/wav")
        else:
            self.reply(404, "Not found")

    def do_POST(self):
        # Browsers won't let other sites send JSON here, so this keeps strange pages from rating clips.
        if self.path != "/rate" or self.headers.get("content-type") != "application/json":
            return self.reply(404, "Not found")
        try:
            save_rating(json.loads(self.rfile.read(int(self.headers.get("content-length", 0)))))
            self.reply(200, "Saved")
        except ValueError as e:
            self.reply(400, str(e))

if __name__ == "__main__":
    print(f"Open http://127.0.0.1:{PORT}  (press Control-C to stop)")
    ThreadingHTTPServer(("127.0.0.1", PORT), Ratings).serve_forever()
