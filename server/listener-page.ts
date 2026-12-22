// The page a listener sees at the shared address: one play button, what is on, and nothing else. It is a fixed
// document (everything that varies arrives as JSON and is written with textContent), and its CSP lists the hashes of
// its own style and script, so nothing else can run on it even if the address were framed or injected into.
import { createHash } from 'node:crypto';
import { LEVELS, OPUS_TYPE, PROBE_BYTES } from './levels.ts';

const STYLE = `
*{box-sizing:border-box;touch-action:manipulation}
input[type=range]{touch-action:pan-y}
@property --c1{syntax:'<color>';inherits:true;initial-value:#1b1033}
@property --c2{syntax:'<color>';inherits:true;initial-value:#2a1458}
@property --c3{syntax:'<color>';inherits:true;initial-value:#4c1d95}
@property --v{syntax:'<percentage>';inherits:true;initial-value:100%}
@property --t1{syntax:'<color>';inherits:true;initial-value:#c4b5fd}
@property --t2{syntax:'<color>';inherits:true;initial-value:#a78bfa}
@property --a1{syntax:'<color>';inherits:true;initial-value:#a855f7}
@property --a2{syntax:'<color>';inherits:true;initial-value:#6366f1}
body{margin:0;height:100vh;height:100dvh;overflow:hidden;display:grid;grid-template:minmax(0,1fr)/minmax(0,1fr);place-items:center;font:16px/1.4 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#e9e5ff;background:linear-gradient(135deg,var(--c1,#1b1033),var(--c2,#2a1458) 55%,var(--c3,#4c1d95));transition:--c1 1.6s,--c2 1.6s,--c3 1.6s,--t1 1.6s,--t2 1.6s,--a1 1.6s,--a2 1.6s}
main{display:flex;flex-direction:column;width:100%;max-width:480px;height:100%;max-height:880px;padding:12px 0 6px;text-align:center}
header{flex:none;display:flex;justify-content:center;align-items:center;min-height:44px;padding:0 64px}
#screens{flex:1 1 0;min-height:0;display:flex;overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory;scroll-behavior:smooth;overscroll-behavior-x:contain;scrollbar-width:none}
#screens::-webkit-scrollbar{display:none}
.calm #screens{scroll-behavior:auto}
.screen{flex:0 0 100%;min-width:0;display:flex;flex-direction:column;padding:8px 24px;overflow-x:hidden;overflow-y:auto;scroll-snap-align:start;scroll-snap-stop:always}
#s-player{justify-content:center}
.what{flex:none;min-width:0}
#dock{flex:none;padding:6px 24px 0}
#tabs{flex:none;display:flex;gap:4px;margin:4px 24px 0;padding:4px;border-radius:99px;background:#ffffff0f}
#tabs button{flex:1;min-width:0;min-height:40px;padding:0 8px;border:0;border-radius:99px;background:none;color:var(--t1,#c4b5fd);font:inherit;font-size:14px;cursor:pointer;transition:background .2s}
#tabs button:hover{background:#ffffff14}
#tabs button[aria-current]{background:#ffffff24;color:#fff;font-weight:600}
#tabs button:focus-visible,#lyrics-btn:focus-visible{outline:3px solid #fff;outline-offset:2px}
#tabs .new::after{content:'';display:inline-block;width:8px;height:8px;margin-left:6px;border-radius:50%;background:#f87171;vertical-align:middle}
.badge{display:inline-flex;align-items:center;gap:8px;padding:4px 12px;border-radius:99px;background:#ffffff14;font-size:13px;color:var(--t1,#c4b5fd)}
.dot{width:8px;height:8px;border-radius:50%;background:#64748b}
.on .dot{background:#f87171;animation:pulse 1.6s ease-in-out infinite}
#stage{flex:1 1 0;min-height:0;max-height:376px;display:grid;place-items:center;container-type:size;margin-bottom:16px}
#stage:has(#art[hidden]),.reading #stage{display:none}
#art{display:block;width:min(260px,70vw,30vh);width:min(100cqw,100cqh,360px);aspect-ratio:1;object-fit:cover;border-radius:16px;box-shadow:0 6px 24px #0008}
#art[hidden]{display:none}
/* The song on now, in the type of the Playlist screen (.words), one size up: white title, artist in the soft tint. */
#sub{margin:0 0 4px;font-size:13px;font-weight:600;color:var(--t1,#c4b5fd);overflow-wrap:anywhere}
h1,#by,#meta{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere}
h1{-webkit-line-clamp:3;margin:0;padding:0 4px;font-size:22px;font-weight:600;line-height:1.25;letter-spacing:-.015em;color:#fff}
#by{margin:2px 0 0;font-size:17px;line-height:1.35;color:var(--t1,#c4b5fd)}
#meta{margin:4px 0 0;font-size:13px;color:var(--t1,#c4b5fd)}
#lyrics-btn{margin:10px 0 0;padding:6px 16px;border:1px solid #ffffff33;border-radius:99px;background:#ffffff14;color:#e9e5ff;font:inherit;font-size:13px;cursor:pointer}
#lyrics-btn:hover{background:#ffffff24}
#lyrics-btn[hidden],#lyrics[hidden]{display:none}
#lyrics .l{display:block;opacity:.6;transition:opacity .3s,color .3s}
#lyrics .l.on{opacity:1;color:#fff;font-weight:600}
#lyrics{flex:1 1 0;min-height:0;overflow:auto;margin:0 0 12px;padding:14px 16px;border-radius:12px;background:#00000040;text-align:start;white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;font-size:14px;line-height:1.6;color:#ddd6fe}
#note{margin:10px 0 0;color:var(--t1,#c4b5fd)}
#note:empty,#sub:empty,#by:empty,#meta:empty{display:none}
#play{position:relative;grid-column:2;display:grid;place-items:center;width:76px;height:76px;padding:0;border:0;border-radius:50%;cursor:pointer;color:#fff;background:linear-gradient(135deg,var(--a1,#a855f7),var(--a2,#6366f1));box-shadow:0 6px 20px color-mix(in srgb,var(--a1,#7c3aed) 40%,transparent);transition:transform .15s,box-shadow .2s,width .25s,height .25s}
#play:hover{transform:scale(1.05)}
#play:active{transform:scale(.96)}
#play:focus-visible{outline:3px solid #fff;outline-offset:11px}
input:focus-visible,a:focus-visible{outline:3px solid #fff;outline-offset:3px}
#play svg{width:36px;height:36px;fill:currentColor;transition:width .25s,height .25s}
#play #ring{position:absolute;inset:-8px;width:calc(100% + 16px);height:calc(100% + 16px);transition:none;fill:none;stroke:#ffffff30;stroke-width:4;transform:rotate(-90deg)}
#play #done{stroke:var(--t1,#c4b5fd);stroke-width:5;stroke-linecap:round;transition:stroke-dashoffset .5s linear}
#pause,.playing #go{display:none}
.playing #pause{display:inline}
#time{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:22px;padding:8px 0;font-size:13px;font-variant-numeric:tabular-nums;color:var(--t1,#c4b5fd);transition:padding .25s}
#pos{grid-column:1;text-align:right}
#rem{grid-column:3;text-align:left}
body:not(.timed) :is(#pos,#rem,#ring){display:none}
#msg{min-height:1.4em;margin:0;font-size:14px;color:#ddd6fe;transition:min-height .25s}
/* Volume: a bar without a knob that fills up and grows under the finger or the mouse. The whole 44px height can be dragged. */
.vol{display:flex;align-items:center;max-width:320px;margin:4px auto 0;color:var(--t1,#c4b5fd)}
.vol[hidden]{display:none}
.vol svg{display:block;width:22px;height:22px;fill:currentColor}
.vol .wave{fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round}
#mute,.vol .loud{flex:none;display:grid;place-items:center;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:inherit}
#mute{cursor:pointer}
#mute:focus-visible{outline:3px solid #fff;outline-offset:-5px}
#mute .wave{visibility:hidden}
#mute:not(.off) svg{transform:translateX(5px)}
#mute.off .wave{visibility:visible}
#volume{--full:#ffffffd9;flex:1;min-width:0;height:44px;margin:0;border-radius:99px;background:none;-webkit-appearance:none;appearance:none;cursor:pointer;forced-color-adjust:none}
#volume:focus-visible{outline:none}
#volume:focus-visible::-webkit-slider-runnable-track{outline:3px solid #fff;outline-offset:4px}
#volume:focus-visible::-moz-range-track{outline:3px solid #fff;outline-offset:4px}
#volume::-webkit-slider-runnable-track{height:6px;border-radius:99px;background:linear-gradient(to right,var(--full) var(--v),#ffffff33 var(--v))}
#volume::-moz-range-track{height:6px;border-radius:99px;background:linear-gradient(to right,var(--full) var(--v),#ffffff33 var(--v))}
#volume::-webkit-slider-thumb{-webkit-appearance:none;width:1px;height:100%;opacity:0}
#volume::-moz-range-thumb{width:1px;height:100%;border:0;opacity:0}
body:not(.calm) #volume::-webkit-slider-runnable-track{transition:height .2s}
body:not(.calm) #volume::-moz-range-track{transition:height .2s}
body:not(.calm) .vol.glide #volume{transition:--v .25s}
@media (hover:hover){#mute:hover{color:#fff}#volume:hover{--full:#fff}#volume:hover::-webkit-slider-runnable-track{height:10px}#volume:hover::-moz-range-track{height:10px}}
#volume:active{--full:#fff}
#volume:active::-webkit-slider-runnable-track{height:14px}
#volume:active::-moz-range-track{height:14px}
.keep{display:flex;justify-content:center;align-items:center;gap:8px;margin:16px 0 0;font-size:13px;color:var(--t1,#c4b5fd);cursor:pointer}
.keep[hidden]{display:none}
.keep input{accent-color:#a855f7}
#countdown{margin:10px 0 0}
#countdown[hidden],.songs[hidden],.quiet[hidden],#ask-part[hidden],#ask-part [hidden]{display:none}
#countdown i{font-style:normal}
#countdown b{display:block;font-size:34px;font-variant-numeric:tabular-nums;color:#fff}
#countdown span{font-size:13px;color:var(--t2,#a78bfa)}
/* The playlist. The fade at the lower edge says that there is more; a scroll bar would push the rows out of line. */
.lists::-webkit-scrollbar{display:none}
.lists{flex:1 1 0;min-height:0;overflow:auto;margin:0 -24px;padding:4px 24px 28px;text-align:left;scrollbar-width:none;-webkit-mask-image:linear-gradient(#000 calc(100% - 28px),transparent);mask-image:linear-gradient(#000 calc(100% - 28px),transparent)}
.lists:focus-visible{outline:3px solid #fff;outline-offset:-3px;border-radius:12px}
.songs+.songs{margin-top:28px}
.quiet{margin:0;font-size:14px;color:var(--t1,#c4b5fd)}
.songs h2{margin:0 0 4px;font-size:20px;font-weight:700;line-height:1.25;letter-spacing:-.015em;color:#fff}
.songs ol{margin:0;padding:0;list-style:none}
.songs li{display:flex;align-items:center;gap:14px;animation:arrive .4s ease-out}
.songs .cover{position:relative;flex:none;display:grid;place-items:center;width:48px;height:48px;overflow:hidden;border-radius:8px;background:#ffffff1a;color:#ffffff8c}
.cover::after{content:'';position:absolute;inset:0;border-radius:inherit;box-shadow:inset 0 0 0 1px #ffffff1a}
.cover svg{width:44%;height:44%;fill:currentColor}
.cover img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
/* The line between two songs starts at the text, so the covers form one column. */
.songs .line{flex:1;min-width:0;align-self:stretch;display:flex;align-items:center;gap:14px;min-height:64px;padding:8px 0}
.songs li+li .line{box-shadow:inset 0 1px #ffffff1a}
.words{flex:1;min-width:0}
.words span{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:1;overflow:hidden;overflow-wrap:anywhere;text-align:left;font-size:14px;line-height:1.35;color:var(--t1,#c4b5fd)}
.words .title{-webkit-line-clamp:2;font-size:16px;font-weight:500;line-height:1.3;color:#fff}
/* Positioned, so the text for screen readers stays inside: loose, it would widen the page from a screen that is out of view. */
.side{position:relative;flex:none;display:flex;align-items:center;gap:6px;font-size:13px;font-variant-numeric:tabular-nums;color:var(--t1,#c4b5fd)}
.side[hidden],.side [hidden]{display:none}
.side svg{display:block;width:14px;height:14px;fill:currentColor}
.side .dots{width:20px;height:20px}
.down svg,svg.down{transform:rotate(180deg)}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
/* A row is one button, which opens the sheet of its track. */
.songs .song{flex:1;min-width:0;display:flex;align-items:center;gap:14px;padding:0;border:0;border-radius:8px;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer;transition:background .2s}
.songs .song:active{background:#ffffff1f}
.songs .song:focus-visible{outline:3px solid #fff;outline-offset:-3px}
@media (hover:hover){.songs .song:hover{background:#ffffff0f}}
/* The song on now: the one raised surface of the screen. */
#now{padding:12px;border-radius:20px;background:#ffffff14;box-shadow:inset 0 0 0 1px #ffffff14}
#now h2{margin:0 0 10px;font-size:13px;font-weight:600;letter-spacing:0;color:var(--t1,#c4b5fd)}
#now .cover{width:72px;height:72px;border-radius:12px;box-shadow:0 4px 14px #0005}
#now .line{min-height:72px;padding:0}
#now .title{font-size:18px;font-weight:600;letter-spacing:-.01em}
#no-songs{display:grid;place-content:center;justify-items:center;gap:4px;min-height:100%;padding:0 16px;text-align:center}
#no-songs[hidden]{display:none}
#no-songs svg{width:44px;height:44px;margin-bottom:10px;fill:#ffffff66}
#no-songs b{font-size:20px;font-weight:700;letter-spacing:-.015em;color:#fff}
#party{flex:1 1 0;min-height:0;display:flex;flex-direction:column;text-align:left}
#party>*{flex:none}
#ask-part{flex:none;padding-top:4px;text-align:left}
#party[hidden],#party [hidden],#party #chat-part[hidden]{display:none}
#party #chat-part{flex:1 1 0;min-height:0;display:flex;flex-direction:column;position:relative}
#chat-part>*{flex:none}
/* Who is here at the left, your own name at the right. The names are one line until tapped. */
#who{display:flex;align-items:center;gap:12px;padding-bottom:10px;box-shadow:0 1px #ffffff1a}
#here{flex:1;min-width:0;padding:2px 0;border:0;background:none;color:#fff;font:inherit;font-size:15px;line-height:1.35;text-align:left;cursor:pointer}
#here small{display:block;font-size:13px;color:var(--t1,#c4b5fd)}
#names{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#here[aria-expanded=true] #names{max-height:7em;overflow:auto;white-space:normal;overflow-wrap:anywhere}
#here:focus-visible,#rename:focus-visible,#newer:focus-visible{outline:3px solid #fff;outline-offset:3px;border-radius:12px}
#party form button,#ask-form button,#rename{border:1px solid #ffffff33;border-radius:99px;padding:8px 16px;background:#ffffff14;color:#e9e5ff;font:inherit;font-size:14px;cursor:pointer}
#party form button:hover,#ask-form button:hover{background:#ffffff24}
#party form button:focus-visible,#ask-form button:focus-visible{outline:3px solid #fff;outline-offset:3px}
#rename{flex:none;display:flex;align-items:center;gap:6px;max-width:50%;min-height:36px;padding:0 14px}
#rename:hover{background:#ffffff24}
#rename:focus-visible{border-radius:99px}
#you{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#rename svg{flex:none;width:14px;height:14px;fill:currentColor;opacity:.7}
#party #name-form{margin-top:12px}
#party form,#ask-form{display:flex;gap:8px;margin:8px 0 0}
#ask-form{margin:0}
#party form input,#ask-form input{flex:1;min-width:0;padding:8px 14px;border:1px solid #ffffff33;border-radius:99px;background:#00000040;color:#fff;font:inherit}
::placeholder{color:#e9e5ffa6}
#chat-part #chat{flex:1 1 0;min-height:0}
/* A conversation: it grows from the bottom, fades out at the top, and yours stand at the right. */
#chat{display:flex;flex-direction:column;overflow-y:auto;margin:0 -24px;padding:28px 24px 6px;list-style:none;font-size:16px;line-height:1.35;color:#fff;scrollbar-width:none;-webkit-mask-image:linear-gradient(transparent,#000 28px);mask-image:linear-gradient(transparent,#000 28px)}
#chat::-webkit-scrollbar{display:none}
#chat:focus-visible{outline:3px solid #fff;outline-offset:-3px;border-radius:12px}
#chat li{position:relative;flex:none;align-self:flex-start;max-width:84%;margin-top:14px;padding-left:38px;overflow-wrap:anywhere;animation:arrive .25s ease-out}
#chat li.joined{margin-top:2px}
#chat li:first-child{margin-top:auto}
#chat b{display:block;overflow:hidden;margin:0 0 3px 13px;font-size:12px;font-weight:600;text-align:left;text-overflow:ellipsis;white-space:nowrap;color:var(--t1,#c4b5fd)}
#chat span{display:block;width:fit-content;max-width:100%;padding:8px 13px;border-radius:19px;background:#ffffff1f;text-align:start}
/* The name is still there for a screen reader where the eye does not need it. */
#chat :is(.joined,.mine) b{position:absolute;width:1px;height:1px;margin:0;clip-path:inset(50%)}
#chat li.joined span{border-top-left-radius:6px}
#chat li:not(.ends) span{border-bottom-left-radius:6px}
#chat li.ends:not(.mine,.note)::before{content:attr(data-initial);content:attr(data-initial) / '';position:absolute;left:0;bottom:3px;display:grid;place-items:center;width:30px;height:30px;border-radius:50%;background:#ffffff2e;font-size:13px;font-weight:600}
#chat .host b{color:#fcd34d}
#chat li.host.ends::before{background:#fcd34d;color:#3b2a00}
#chat .mine{align-self:flex-end;padding-left:0}
#chat .mine span{margin-left:auto;background:var(--a2,#6366f1);background:color-mix(in srgb,var(--a2,#6366f1) 88%,#000)}
#chat li.mine span{border-radius:19px}
#chat li.mine.joined span{border-top-right-radius:6px}
#chat li.mine:not(.ends) span{border-bottom-right-radius:6px}
#chat li.big span{padding:0 4px;background:none;font-size:36px;line-height:1.2}
#chat li.note{align-self:center;max-width:100%;padding:0;text-align:center;font-size:13px;color:var(--t1,#c4b5fd)}
#newer{position:absolute;bottom:64px;left:50%;transform:translateX(-50%);padding:8px 16px;border:0;border-radius:99px;background:#fff;color:#1b1033;font:inherit;font-size:13px;font-weight:600;box-shadow:0 4px 16px #0006;cursor:pointer}
/* Writing: the send button sits in the field, and lights up once there is something to send. */
#party #chat-form{position:relative}
#party #chat-form input{min-height:44px;padding-right:50px;text-overflow:ellipsis}
#party #chat-form button{position:absolute;right:5px;top:5px;display:grid;place-items:center;width:34px;height:34px;padding:0;border:0;border-radius:50%;background:var(--a1,#a855f7);color:#fff;transition:background .2s,opacity .2s}
#party #chat-form input:placeholder-shown+button{background:#ffffff1f;opacity:.6}
#chat-form svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
.blank{flex:1 1 0;min-height:0;display:grid;place-content:center;justify-items:center;gap:4px;margin:0;padding:0 16px;text-align:center;font-size:14px;color:var(--t1,#c4b5fd)}
#party .blank{flex:1 1 0}
.blank[hidden]{display:none}
.blank svg{width:44px;height:44px;margin-bottom:10px;fill:#ffffff66}
.blank b{font-size:20px;font-weight:700;letter-spacing:-.015em;color:#fff}
#mine{max-height:60px;overflow:auto;margin:8px 0 0;padding:0 14px;list-style:none;font-size:13px;color:#fff}
#mine li{display:flex;justify-content:space-between;gap:12px;margin:4px 0}
#mine span:first-child{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#mine span:last-child{flex:none;color:var(--t1,#c4b5fd)}
.problem:empty{display:none}
.problem{margin:4px 0 0;font-size:13px;color:#fecaca}
.react{flex:none;align-self:center;display:flex;justify-content:center;gap:4px;max-width:100%;margin:10px 0 0;padding:3px 8px;border-radius:99px;background:#ffffff12}
.react button{flex:0 1 46px;min-width:0;height:42px;padding:0;border:0;border-radius:50%;background:none;color:#fff;font-size:24px;line-height:1;cursor:pointer;transition:transform .12s,background .2s}
.react button:hover:not(:disabled){background:#ffffff1f;transform:scale(1.12)}
.react button:active:not(:disabled){transform:scale(.88)}
.react button:disabled{opacity:.35;cursor:default}
.react button:focus-visible{outline:3px solid #fff;outline-offset:3px}
#floaters{position:fixed;inset:0;overflow:hidden;pointer-events:none}
.fl{position:absolute;bottom:-10px;display:flex;flex-direction:column;align-items:center;font-size:34px;line-height:1;animation:rise 3s ease-out forwards}
.fl small{margin-top:3px;padding:1px 8px;border-radius:99px;background:#0006;font-size:11px;color:#fff}
@keyframes rise{0%{transform:translateY(0) scale(.6);opacity:0}10%{opacity:1;transform:translateY(-40px) scale(1)}100%{transform:translateY(-72vh) translateX(var(--dx,0)) scale(1.1);opacity:0}}
#settings-btn{position:fixed;top:12px;right:12px;z-index:5;width:44px;height:44px;display:grid;place-items:center;padding:0;border:1px solid #ffffff22;border-radius:50%;background:#ffffff14;color:#e9e5ff;cursor:pointer;transition:background .2s,transform .12s}
#settings-btn:hover{background:#ffffff26}
#settings-btn:active{transform:scale(.92)}
#settings-btn:focus-visible,#settings button:focus-visible{outline:3px solid #fff;outline-offset:3px}
#settings-btn svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round}
#settings-btn svg circle{fill:var(--c1,#1b1033)}
#settings,#track{position:fixed;inset:0;z-index:20;display:grid;align-items:end;justify-items:center;background:#000a}
#settings[hidden],#track[hidden]{display:none}
.sheet{color-scheme:dark;width:100%;max-width:420px;max-height:88vh;overflow:auto;padding:18px 20px 26px;border:1px solid #ffffff22;border-radius:20px 20px 0 0;background:linear-gradient(160deg,var(--c2,#2a1458),var(--c1,#1b1033));box-shadow:0 -10px 50px #0008;text-align:left;animation:sheet .22s ease-out}
@media (min-width:600px){#settings,#track{align-items:center}.sheet{border-radius:20px;box-shadow:0 20px 60px #0008}}
.sheet-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:6px}
.sheet h2{margin:0;font-size:20px}
#track .sheet{text-align:center}
#track .sheet-head{justify-content:flex-end;margin:0}
#track-cover{position:relative;display:grid;place-items:center;width:min(180px,28vh);aspect-ratio:1;margin:0 auto 14px;overflow:hidden;border-radius:14px;background:#ffffff1a;color:#ffffff8c}
#track-cover svg{width:44%;height:44%;fill:currentColor}
#track h2{color:#fff;line-height:1.25;overflow-wrap:anywhere}
#track p{margin:4px 0 0;font-size:14px;color:var(--t1,#c4b5fd);overflow-wrap:anywhere}
#track p:empty{display:none}
#track .hint{margin-top:10px;font-size:12px}
#track .problem{color:#fecaca}
#rate{display:flex;gap:12px;margin-top:18px}
#rate[hidden],#rate-hint[hidden]{display:none}
#rate button{flex:1;min-width:0;min-height:48px;display:flex;align-items:center;justify-content:center;gap:8px;padding:0 12px;border:1px solid #ffffff33;border-radius:99px;background:#ffffff14;color:#e9e5ff;font:inherit;font-size:15px;font-weight:600;font-variant-numeric:tabular-nums;cursor:pointer;transition:background .2s,transform .12s}
#rate svg{width:22px;height:22px;fill:currentColor}
#rate button:active:not(:disabled){transform:scale(.96)}
#rate button[aria-pressed=true]{background:#fff;border-color:#fff;color:#1b1033}
#rate button:disabled{opacity:.35;cursor:default}
#rate button:focus-visible,#track-close:focus-visible{outline:3px solid #fff;outline-offset:3px}
.sheet h3{margin:18px 0 4px;font-size:12px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--t2,#a78bfa)}
#settings-close,#track-close{width:36px;height:36px;border:0;border-radius:50%;background:#ffffff14;color:#e9e5ff;font-size:16px;cursor:pointer}
#settings-close:hover,#track-close:hover{background:#ffffff26}
.opt{display:flex;align-items:flex-start;gap:10px;padding:10px 0;border-top:1px solid #ffffff14;font-size:14px;cursor:pointer}
.opt input{margin-top:3px;accent-color:#a855f7}
.opt small{display:block;color:var(--t1,#c4b5fd);font-size:12px}
.levels{margin:0;padding:0;border:0}
.levels legend{padding:10px 0 8px;font-size:14px}
.sheet .keep{justify-content:flex-start;margin:0}
.hint{margin:6px 0 0;font-size:13px;color:var(--t1,#c4b5fd)}
#forget{margin-top:8px;padding:8px 16px;border:1px solid #ffffff33;border-radius:99px;background:#ffffff14;color:#e9e5ff;font:inherit;font-size:13px;cursor:pointer}
#forget:hover{background:#ffffff24}
.calm,.calm *{animation:none!important;transition:none!important}
@keyframes arrive{from{opacity:0;transform:translateY(6px)}}
@keyframes sheet{from{transform:translateY(24px);opacity:0}}
@keyframes pulse{50%{opacity:.35}}
@media (prefers-reduced-motion:reduce){body:not(.motion),body:not(.motion) *{animation:none!important;transition:none!important}body:not(.motion) #screens{scroll-behavior:auto}}

/* A phone on its side: no room for the picture, which the row has shown, if Like and Dislike are to be seen. */
@media (max-height:480px){#track .sheet{max-width:560px;max-height:96vh;padding:12px 20px 14px}#track-cover{display:none}#track h2{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}#track p{margin-top:2px}#track .hint{margin-top:6px}#rate{margin-top:10px}}
@media (max-height:600px){.songs+.songs{margin-top:18px}.songs h2{font-size:18px}.songs .cover{width:40px;height:40px}.songs .line{min-height:52px;padding:6px 0}#now{padding:10px}#now h2{margin-bottom:6px}#now .cover{width:52px;height:52px}#now .line{min-height:52px}#now .title{font-size:16px}}
/* Playlist and Chat: a small play button, and no empty line under it, leave the height to the lists. 44px is the least that is easy to tap. */
.small #play{width:44px;height:44px}
.small #play svg{width:22px;height:22px}
.small #play #ring{inset:-5px;width:calc(100% + 10px);height:calc(100% + 10px)}
.small #time{gap:15px;padding:5px 0}
.small #msg{min-height:0}
/* Short: smaller buttons. A phone on its side (next block): tabs beside the status, two columns, the play button at the left. */
@media (max-height:560px){
main{padding-top:6px}
#play{width:48px;height:48px}
#play svg{width:24px;height:24px}
#play #ring{inset:-6px;width:calc(100% + 12px);height:calc(100% + 12px)}
#time{gap:16px;padding:6px 0}
.react button{flex-basis:40px;height:40px;font-size:19px}
}
@media (max-height:480px) and (min-width:500px){
main{max-width:860px;display:grid;grid-template:auto minmax(0,1fr) auto/minmax(0,1fr) minmax(0,auto)}
header{justify-content:flex-start;padding:0 0 0 24px}
#tabs{margin:0 68px 0 12px}
#tabs button{min-height:36px;padding:0 14px;white-space:nowrap}
#screens,#dock{grid-column:1/3}
#dock{display:grid;grid-template-columns:auto 1fr;column-gap:14px;align-items:center;padding-bottom:4px;text-align:left}
#screens{grid-row:2}
#tabs{grid-row:1;grid-column:2}
#s-player{flex-direction:row;align-items:center;gap:24px}
#s-player>*{align-self:stretch;margin-bottom:0}
#s-player .what{flex:1 1 0;align-self:center;max-height:100%;overflow:auto}
h1{font-size:20px}
#by{font-size:16px}
#countdown{margin-top:4px}
#countdown b{font-size:24px;line-height:1.2}
.vol{margin-top:2px}
#s-list{flex-direction:row;gap:24px}
.lists{margin-right:0;padding-right:4px}
#ask-part{flex:0 1 42%;min-width:0;padding:0;overflow:auto}
#s-chat{display:grid;grid-template:auto auto auto auto minmax(0,1fr)/2fr 3fr;column-gap:24px}
#party{display:contents}
#who,#name-form,#name-problem,#s-chat .react{grid-column:1;min-width:0}
#party #chat-part{grid-column:2;grid-row:1/6;margin:0}
#s-chat .react{grid-row:5;align-self:end;justify-self:start}
#no-party,#chat-off{grid-column:2;grid-row:1/6}
}
/* Typing on a phone: the keyboard leaves so little room that only the screen being typed in is shown. */
@media (max-height:480px) and (pointer:coarse){main:has(form input:focus) :is(#dock,#tabs,#react){display:none}}
`;

const SCRIPT = `
const base = location.pathname.replace(/\\/$/, '');
const $ = (id) => document.getElementById(id);
const audio = $('audio'), play = $('play'), root = document.body, art = $('art');
let live = false, wanted = false, hearing = false, shown = '', tries = 0, timer = 0, stall = 0;
let clock = { elapsed: 0, length: 0, at: 0 };
// When the planned start is, on this page's own running clock (0: none), and whether the page has asked again since.
let startsAt = 0, asked = false;
art.addEventListener('error', () => { art.hidden = true; tint(null); });
art.addEventListener('load', () => tintFrom(art));

// Colours from the cover art, set on the body through the style object (which the CSP allows). The properties are
// registered in the style above, so a change of cover fades into the next. No art, or an image that cannot be read,
// puts the default purple back.
const TINT = ['c1', 'c2', 'c3', 't1', 't2', 'a1', 'a2'];
// The cover's own colours: pixels are grouped by likeness (in OKLab, where distance matches what the eye sees), the
// three groups that matter most are kept (common ones, with colourful ones favoured), and each is only made darker or
// lighter as far as reading the text needs, so its hue stays that of the picture.
const toLab = (r, g, b) => {
  const lin = (v) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  const R = lin(r), G = lin(g), B = lin(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
// Back to #rrggbb, giving up some colourfulness where the screen cannot show it at that lightness (the hue holds).
const hex = (L, C, H) => {
  for (let c = C; ; c -= 0.005) {
    const a = Math.max(c, 0) * Math.cos(H), b = Math.max(c, 0) * Math.sin(H);
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
    if (c > 0 && rgb.some((v) => v < -0.001 || v > 1.001)) continue;
    return '#' + rgb.map((v) => {
      v = Math.min(1, Math.max(0, v));
      return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)).toString(16).padStart(2, '0');
    }).join('');
  }
};
const apart = (p, q) => Math.hypot(p.lab[0] - q.lab[0], p.lab[1] - q.lab[1], p.lab[2] - q.lab[2]);
const paletteOf = (px) => {
  const bins = new Map();
  let total = 0;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) continue;
    const key = (px[i] >> 4) * 256 + (px[i + 1] >> 4) * 16 + (px[i + 2] >> 4);
    const bin = bins.get(key) || [0, 0, 0, 0];
    bin[0] += px[i]; bin[1] += px[i + 1]; bin[2] += px[i + 2]; bin[3] += 1;
    bins.set(key, bin);
    total += 1;
  }
  if (!total) return null;
  const groups = [];
  for (const [r, g, b, n] of [...bins.values()].sort((p, q) => q[3] - p[3])) {
    const one = { lab: toLab(r / n, g / n, b / n), n };
    const near = groups.find((group) => apart(group, one) < 0.09);
    if (!near) { groups.push(one); continue; }
    near.lab = near.lab.map((v, i) => (v * near.n + one.lab[i] * n) / (near.n + n));
    near.n += n;
  }
  for (const group of groups) {
    group.chroma = Math.hypot(group.lab[1], group.lab[2]);
    group.hue = Math.atan2(group.lab[2], group.lab[1]);
    group.score = (group.n / total) * (0.25 + Math.min(group.chroma, 0.2) * 8);
  }
  groups.sort((p, q) => q.score - p.score);
  // A speck of colour is not what the cover looks like: under 3% of the picture does not count.
  const picked = [groups[0]];
  for (const group of groups) {
    if (picked.length < 3 && group.n >= total * 0.03 && picked.every((other) => apart(other, group) > 0.13)) picked.push(group);
  }
  const main = picked[0], second = picked[1] || main, third = picked[2] || main;
  // Background: dark covers stay dark and light ones lighter, inside the range that light text reads on.
  const back = (group, scale) => {
    const L = (0.19 + 0.3 * group.lab[0]) * scale;
    return hex(L, group.chroma * Math.min(1, (L / Math.max(group.lab[0], 0.01)) * 1.9), group.hue);
  };
  const accent = picked.reduce((best, group) => (group.chroma > best.chroma ? group : best));
  return {
    c1: back(third, third === main ? 0.6 : 0.85),
    c2: back(main, 1),
    c3: back(second, second === main ? 1.25 : 1),
    t1: hex(0.91, Math.min(accent.chroma, 0.08), accent.hue),
    t2: hex(0.83, Math.min(accent.chroma, 0.11), accent.hue),
    // The play button: the most colourful of them, bright enough to stand out and dark enough for its white icon.
    a1: hex(0.63, Math.min(accent.chroma, 0.2), accent.hue),
    a2: hex(0.5, Math.min(accent.chroma, 0.18), accent.hue),
  };
};
// Settings can turn the colours off; the last palette is kept so turning them back on needs no new picture.
let colours = (() => { try { return localStorage.getItem('pref-colours') !== '0'; } catch { return true; } })();
let lastPalette = null;
const tint = (palette) => {
  lastPalette = palette;
  const style = document.body.style;
  for (const k of TINT) { if (palette && colours) style.setProperty('--' + k, palette[k]); else style.removeProperty('--' + k); }
};
const tintFrom = (img) => {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 48;
    const g = canvas.getContext('2d', { willReadFrequently: true });
    // Only the middle square: that is what the page shows, and video thumbnails often carry bars at the sides.
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    g.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 48, 48);
    tint(paletteOf(g.getImageData(0, 0, 48, 48).data));
  } catch { tint(null); }
};

let trackId = '', hasLyrics = false, hasSynced = false, lyricsOpen = false, lyricsFor = '';
let synced = [], syncedEls = [], syncedAt = -2, userScrolled = 0;
const shownDate = (d) => {
  const m = /^(\\d{4})-(\\d{2})-(\\d{2})/.exec(d || '');
  if (!m) return d || '';
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
};
const closeLyrics = () => {
  lyricsOpen = false; lyricsFor = ''; synced = []; syncedEls = []; syncedAt = -2;
  $('lyrics').hidden = true;
  root.classList.remove('reading');
  $('lyrics-btn').textContent = 'Lyrics';
  $('lyrics-btn').setAttribute('aria-expanded', 'false');
};
const loadLyrics = async (title) => {
  lyricsFor = title;
  synced = []; syncedEls = []; syncedAt = -2;
  try {
    if (hasSynced) {
      const t = await fetch(base + '.synced?t=' + encodeURIComponent(title), { cache: 'no-store' });
      if (t.ok) {
        const lines = await t.json();
        if (lyricsFor !== title || !lyricsOpen || !Array.isArray(lines) || !lines.length) return;
        const box = $('lyrics');
        box.textContent = '';
        syncedEls = lines.map((l) => {
          const el = document.createElement('span');
          el.className = 'l';
          el.textContent = String(l[1]) || '\u00a0';
          box.append(el);
          return el;
        });
        synced = lines.map((l) => Number(l[0]) || 0);
        follow(elapsedNow());
        return;
      }
    }
    const r = await fetch(base + '.lyrics?t=' + encodeURIComponent(title), { cache: 'no-store' });
    if (!r.ok) throw new Error();
    const body = await r.text();
    if (lyricsFor === title && lyricsOpen) $('lyrics').textContent = body;
  } catch { if (lyricsFor === title) $('lyrics').textContent = 'The lyrics are not available.'; }
};
// The line being sung gets the light; the box follows unless the listener is reading elsewhere in it.
const elapsedNow = () => clock.elapsed + (performance.now() - clock.at) / 1000;
const follow = (at) => {
  if (!synced.length) return;
  let line = -1;
  for (let i = 0; i < synced.length && synced[i] <= at; i++) line = i;
  if (line === syncedAt) return;
  if (syncedAt >= 0) syncedEls[syncedAt].classList.remove('on');
  syncedAt = line;
  if (line < 0) return;
  const el = syncedEls[line], box = $('lyrics');
  el.classList.add('on');
  if (performance.now() - userScrolled < 5000) return;
  box.scrollTop += el.getBoundingClientRect().top - box.getBoundingClientRect().top - (box.clientHeight - el.offsetHeight) / 2;
};
for (const e of ['wheel', 'touchmove', 'pointerdown']) $('lyrics').addEventListener(e, () => { userScrolled = performance.now(); }, { passive: true });
$('lyrics-btn').addEventListener('click', () => {
  if (lyricsOpen) return closeLyrics();
  lyricsOpen = true;
  $('lyrics').hidden = false;
  root.classList.add('reading');
  $('lyrics').textContent = '';
  $('lyrics-btn').textContent = 'Hide lyrics';
  $('lyrics-btn').setAttribute('aria-expanded', 'true');
  loadLyrics(trackId);
});

let awake = false, lock = null, lastTrack = '';
const wake = async () => {
  if (!awake || !wanted || !navigator.wakeLock || document.visibilityState !== 'visible' || lock) return;
  try {
    lock = await navigator.wakeLock.request('screen');
    lock.addEventListener('release', () => { lock = null; });
  } catch { lock = null; }
};
const unwake = () => { if (lock) lock.release().catch(() => undefined); lock = null; };
const remembered = () => { try { return localStorage.getItem('keepAwake') === '1'; } catch { return false; } };
if (navigator.wakeLock) {
  $('keep').hidden = false;
  awake = $('awake').checked = remembered();
  $('awake').addEventListener('change', (e) => {
    awake = e.target.checked;
    try { localStorage.setItem('keepAwake', awake ? '1' : '0'); } catch { /* private mode */ }
    if (awake) wake(); else unwake();
  });
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  wake();
  // Coming back to the page: pick the stream up again if the phone let it go while away.
  if (wanted && live && (audio.paused || !hearing) && !timer) connect();
});

const text = (id, value) => { $(id).textContent = value; };
const sync = () => {
  root.classList.toggle('on', live);
  root.classList.toggle('playing', wanted);
  play.setAttribute('aria-label', wanted ? 'Pause' : 'Play');
  if (navigator.mediaSession) navigator.mediaSession.playbackState = wanted ? 'playing' : 'paused';
  if (wanted) wake(); else unwake();
};
// Quality: every level is its own address. On Automatic the page starts with the best one, goes down a level when the
// music keeps stopping and a test shows the connection is slow, and goes up again only after a long calm spell and a test that shows there is room. If the
// better level does not hold, the next try waits twice as long, so it does not go back and forth.
const LEVELS = ${JSON.stringify(LEVELS.map(({ kbps, name, suffix, opus }) => ({ kbps, name, suffix, opus: opus?.suffix })))};
const PROBE_BYTES = ${PROBE_BYTES};
// The lower levels sound much better as Opus. Not on Apple devices until somebody has heard it last there, also with the
// phone locked: add #opus to the address to try. Where it will not start three times in a row, MP3 takes over.
const opusHere = () => Boolean(audio.canPlayType && audio.canPlayType('${OPUS_TYPE}')) && (!/Apple/.test(navigator.vendor || '') || location.hash === '#opus');
let opus = opusHere();
let opusFails = 0;
const address = () => (opus && LEVELS[level].opus) || LEVELS[level].suffix;
const showLevel = () => text('level-now', 'Now: ' + LEVELS[level].name + ' (' + LEVELS[level].kbps + ' kbps, ' + (address() === LEVELS[level].opus ? 'Opus' : 'MP3') + ')');
// Adding #opus to the address of an open page does not load it again.
addEventListener('hashchange', () => {
  const before = address();
  opus = opusHere(); opusFails = 0;
  if (address() !== before) connect();
});
const MINUTE = 60000, LONGEST = 30 * MINUTE;
const savedQuality = (() => { try { return localStorage.getItem('pref-quality'); } catch { return null; } })();
let level = LEVELS.findIndex((l) => String(l.kbps) === savedQuality), auto = level < 0;
if (auto) level = 0;
let stalls = [], stoppedAt = 0, calmSince = 0, raisedAt = -Infinity, patience = 3 * MINUTE, testing = false;
const canDrop = () => auto && level < LEVELS.length - 1;
const setLevel = (to, note) => {
  level = to;
  tries = 0;
  connect(note);
};
const drop = () => {
  if (!canDrop()) return false;
  if (performance.now() - raisedAt < 5 * MINUTE) patience = Math.min(patience * 2, LONGEST);
  raisedAt = -Infinity;
  setLevel(level + 1, 'Slow connection. Switching to a lighter stream...');
  return true;
};
// Room for a level means the test data arrives at twice its speed, next to the music that is playing.
const hasRoom = async (kbps) => {
  const abort = new AbortController();
  const late = setTimeout(() => abort.abort(), PROBE_BYTES * 8 / (kbps * 2));
  try {
    const r = await fetch(base + '.probe?r=' + Date.now(), { cache: 'no-store', signal: abort.signal });
    return r.ok && (await r.arrayBuffer()).byteLength === PROBE_BYTES;
  } catch { return false; }
  finally { clearTimeout(late); }
};
// Changing level is a short gap, so it is done as a new track starts, or after a much longer calm in a long one. Not
// while the page is hidden: a locked phone may refuse to start the audio again.
const raise = async (newTrack) => {
  const ready = () => auto && level > 0 && wanted && live && hearing && document.visibilityState === 'visible';
  if (testing || !ready() || performance.now() - calmSince < patience * (newTrack ? 1 : 4)) return;
  const from = level, since = calmSince;
  testing = true;
  const room = await hasRoom(LEVELS[from - 1].kbps);
  testing = false;
  if (level !== from || calmSince !== since || !ready()) return;
  if (!room) { calmSince = performance.now(); return; }
  raisedAt = performance.now();
  setLevel(from - 1, 'Switching to better sound...');
};

const detach = () => {
  clearTimeout(timer); clearTimeout(stall); timer = 0; stall = 0;
  stalls = []; calmSince = performance.now();
  hearing = false;
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
};
const stop = (message) => {
  wanted = false; tries = 0;
  detach();
  text('msg', message || '');
  sync();
};
const connect = async (note) => {
  showLevel();
  if (!wanted || !live) return;
  detach();
  text('msg', note || (tries ? 'Reconnecting...' : 'Connecting...'));
  const src = base + address() + '?r=' + Date.now();
  audio.src = src;
  try { await audio.play(); }
  catch (e) {
    if (audio.getAttribute('src') !== src) return; // replaced by a newer connection, which answers for itself
    if (e && e.name === 'NotAllowedError') stop('The stream is live. Press play to listen.');
    else retry();
  }
};
const retry = () => {
  if (!wanted) return;
  if (!hearing && address() === LEVELS[level].opus && ++opusFails > 2) opus = false;
  detach();
  text('msg', 'Reconnecting...');
  sync();
  const delay = tries ? Math.min(1000 * 2 ** (tries - 1), 10000) : 250;
  tries += 1;
  timer = setTimeout(() => { timer = 0; connect(); }, delay);
};
const offAir = () =>
  wanted
    ? startsAt ? 'You are in. The music starts by itself.' : 'Waiting for the host to go live...'
    : startsAt ? 'Press play now and the music starts by itself.' : 'The stream is off right now. Press play to join when it starts.';
const start = () => {
  wanted = true; tries = 0;
  sync();
  if (live) connect();
  else { text('msg', ''); text('note', offAir()); }
};

play.addEventListener('click', () => (wanted ? stop('') : start()));
audio.addEventListener('playing', () => { hearing = true; tries = 0; opusFails = 0; clearTimeout(stall); stall = 0; text('msg', ''); sync(); });
// Chrome sends one more of these after the music has stopped, so only real progress means it goes on.
audio.addEventListener('timeupdate', () => { if (audio.currentTime > stoppedAt + 0.5) { clearTimeout(stall); stall = 0; } });
audio.addEventListener('waiting', async () => {
  if (!wanted || stall) return;
  if (performance.now() - movedAt < MINUTE) { movedAt = -Infinity; return retry(); }
  stoppedAt = audio.currentTime;
  // Only a stop in music that was playing counts as a repeat: the wait at the start of a connection is normal.
  if (hearing) {
    const now = performance.now();
    stalls = stalls.filter((at) => now - at < MINUTE).concat(now);
    calmSince = now;
  }
  const again = stalls.length > 1, src = audio.getAttribute('src'), mine = stall = setTimeout(retry, 12000);
  if (!canDrop()) return;
  // The station may be what paused (the host skipped a song): a lighter stream helps only if this connection is slow.
  if ((await hasRoom(LEVELS[level].kbps)) || !wanted || audio.getAttribute('src') !== src) return;
  if (again) drop();
  else if (stall === mine) { clearTimeout(stall); stall = setTimeout(() => { if (!drop()) retry(); }, 5000); }
});
audio.addEventListener('error', () => wanted && audio.getAttribute('src') && retry());
audio.addEventListener('ended', () => wanted && retry());
// Paused from outside the page (lock screen, headphones unplugged): the page follows, so the button tells the truth.
// Browsers also send this just before 'ended', when the connection closed: that one is for the reconnect.
audio.addEventListener('pause', () => { if (wanted && !audio.ended && audio.getAttribute('src')) stop(''); });
if (navigator.mediaSession) {
  const handlers = { play: () => { if (!wanted) start(); }, pause: () => { if (wanted) stop(''); }, stop: () => { if (wanted) stop(''); } };
  for (const [action, handler] of Object.entries(handlers)) {
    try { navigator.mediaSession.setActionHandler(action, handler); } catch { /* not supported here */ }
  }
}
// Another network (wifi to mobile data): the old connection is dead, but the browser may wait on it for minutes. What is
// in hand plays on; the moment it runs out, connect anew instead of hoping.
let movedAt = -Infinity;
const moved = () => {
  movedAt = performance.now();
  tries = 0;
  if (timer) { clearTimeout(timer); timer = 0; connect(); }
  refresh();
};
window.addEventListener('online', moved);
if (navigator.connection && navigator.connection.addEventListener) navigator.connection.addEventListener('change', () => { if (navigator.onLine) moved(); });
// The last resort: some browsers stop without any event. Music that should play but has not moved for 15 s is started again.
let lastAt = -1, movingAt = performance.now();
setInterval(() => {
  const now = performance.now();
  if (!wanted || !live || timer || !audio.getAttribute('src') || audio.currentTime !== lastAt) { lastAt = audio.currentTime; movingAt = now; return; }
  if (now - movingAt > 15000) { movingAt = now; retry(); }
}, 1000);

const clockText = (seconds) => {
  const s = Math.max(0, Math.floor(seconds));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
};
const countText = (left) => {
  const s = Math.ceil(left), days = Math.floor(s / 86400), hours = Math.floor(s / 3600) % 24;
  const rest = String(Math.floor(s / 60) % 60).padStart(hours || days ? 2 : 1, '0') + ':' + String(s % 60).padStart(2, '0');
  return (days ? days + (days === 1 ? ' day ' : ' days ') : '') + (hours || days ? hours + ':' : '') + rest;
};
const countdown = () => {
  const on = !live && startsAt > 0;
  $('countdown').hidden = !on;
  if (!on) return;
  const left = (startsAt - performance.now()) / 1000;
  text('soon', left > 0 ? 'Starts in' : '');
  text('left', left > 0 ? countText(left) : 'Starting...');
  if (left <= 0 && !asked) { asked = true; setTimeout(refresh, 1000); }
};
// ---- the settings and the sheet of a track: one opens at a time, keeps the focus inside and gives it back. ----
let dialog = null, returnTo = null;
const openDialog = (box, closer, from) => {
  returnTo = from;
  dialog = box;
  box.hidden = false;
  closer.focus();
};
const closeDialog = () => {
  if (!dialog) return;
  dialog.hidden = true;
  if (dialog.id === 'settings') $('settings-btn').setAttribute('aria-expanded', 'false');
  else opened = null;
  dialog = null;
  // A row that has left the list cannot take the focus back: the list does.
  (returnTo && returnTo.isConnected ? returnTo : document.querySelector('.lists')).focus();
};
document.addEventListener('keydown', (e) => {
  if (!dialog) return;
  if (e.key === 'Escape') return closeDialog();
  if (e.key !== 'Tab') return;
  const items = [...dialog.querySelectorAll('button, input')].filter((el) => !el.disabled && !el.closest('[hidden]'));
  const first = items[0], last = items[items.length - 1], at = items.indexOf(document.activeElement);
  if (e.shiftKey && at <= 0) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && (at < 0 || document.activeElement === last)) { e.preventDefault(); first.focus(); }
});
// The listener's choices and the totals of just those tracks, as the server last told them.
let rated = {}, ratingsOn = true, connected = false, opened = null, rating = false;
const coverInto = (box, src) => {
  // The note lies under the picture, so it shows where there is none or it does not load.
  const note = $('i-note').cloneNode(true);
  note.removeAttribute('id');
  box.replaceChildren(note);
  box.dataset.src = src || '';
  if (!src) return;
  const img = document.createElement('img');
  img.alt = '';
  img.addEventListener('error', () => img.remove());
  img.src = src;
  box.append(img);
};
const svg = (cls, path) => {
  const make = (tag) => document.createElementNS('http://www.w3.org/2000/svg', tag);
  const icon = make('svg'), line = make('path');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('aria-hidden', 'true');
  if (cls) icon.setAttribute('class', cls);
  line.setAttribute('d', path);
  icon.append(line);
  return icon;
};
const THUMB = 'M2 10h4v11H2zM8 10.500 12.500 3a2 2 0 0 1 2.400 2.500L14 9h5.500a2 2 0 0 1 2 2.400l-1.400 8a2 2 0 0 1-2 1.600H8z';
// Only your own choice stands in a row, never the totals.
const paintRow = (li) => {
  const mine = rated[li.data.id] && rated[li.data.id].mine;
  const mark = li.querySelector('.mine'), say = mine ? (mine > 0 ? 'You liked this' : 'You disliked this') : '';
  mark.hidden = !mine;
  mark.classList.toggle('down', mine < 0);
  if (mark.lastChild.textContent !== say) mark.lastChild.textContent = say;
  li.querySelector('.side').hidden = !mine && !li.querySelector('.ago').textContent && !li.querySelector('.dots');
};
const count = (n) => (n > 999 ? (n / 1000).toFixed(1).replace('.0', '') + 'k' : String(n));
const WHERE = { now: () => 'Playing now', 'up-next': () => 'Up next', played: (song) => 'Played ' + agoText(song.ago) };
const paintSheet = () => {
  if (!opened) return;
  const rows = [...document.querySelectorAll('.songs:not([hidden]) li')];
  const same = (d) => (opened.id ? d.id === opened.id : d.title === opened.title);
  const row = rows.find((li) => same(li.data) && li.data.where === opened.where) || rows.find((li) => same(li.data));
  if (row) opened = row.data;
  text('track-title', opened.title);
  text('track-artist', opened.artist || '');
  const album = opened.album && opened.album.trim().toLowerCase() !== opened.title.trim().toLowerCase() ? opened.album : '';
  text('track-meta', [album, /^\\d{4}/.exec(opened.date || '')?.[0]].filter(Boolean).join(' \u00b7 '));
  text('track-when', row ? WHERE[opened.where](opened) : '');
  text('track-by', opened.by ? 'Requested by ' + opened.by : '');
  if ($('track-cover').dataset.src !== (opened.src || '')) coverInto($('track-cover'), opened.src);
  const show = ratingsOn && Boolean(opened.id), mine = rated[opened.id];
  $('rate').hidden = $('rate-hint').hidden = !show;
  for (const [id, value, word, total] of [['like', 1, 'Like', mine && mine.up], ['dislike', -1, 'Dislike', mine && mine.down]]) {
    const b = $(id);
    b.disabled = !connected || !row;
    b.setAttribute('aria-pressed', String(Boolean(mine) && mine.mine === value));
    b.setAttribute('aria-label', mine ? word + ', ' + total + ' ' + word.toLowerCase() + (total === 1 ? '' : 's') : word);
    b.lastElementChild.textContent = mine ? count(total) : word;
  }
};
const paintRatings = () => {
  for (const li of document.querySelectorAll('.songs li')) paintRow(li);
  paintSheet();
};
const openTrack = (song, from) => {
  opened = song;
  text('rate-problem', '');
  $('track-cover').dataset.src = '-';
  paintSheet();
  openDialog($('track'), $('track-close'), from);
};
const rate = async (value) => {
  if (rating || !opened) return;
  rating = true;
  const mine = rated[opened.id] && rated[opened.id].mine;
  const why = await say('rate', mine === value ? 0 : value, { id: opened.id });
  rating = false;
  text('rate-problem', why);
};
for (const [id, value] of [['like', 1], ['dislike', -1]]) {
  $(id).prepend(svg(value < 0 ? 'down' : '', THUMB));
  $(id).addEventListener('click', () => rate(value));
}
$('track-close').addEventListener('click', closeDialog);
$('track').addEventListener('click', (e) => { if (e.target === $('track')) closeDialog(); });

const songLine = (song) => {
  const li = document.createElement('li'), open = document.createElement('button'), cover = document.createElement('span'), line = document.createElement('span'), words = document.createElement('span');
  open.type = 'button'; open.className = 'song'; open.setAttribute('aria-haspopup', 'dialog');
  open.addEventListener('click', () => openTrack(li.data, open));
  cover.className = 'cover'; line.className = 'line'; words.className = 'words';
  coverInto(cover, song.src);
  for (const [part, cls] of [[song.title, 'title'], [song.artist, 'artist']]) {
    if (!part) continue;
    const span = document.createElement('span');
    span.className = cls;
    span.dir = 'auto';
    span.textContent = part;
    words.append(span);
  }
  const side = document.createElement('span'), mine = document.createElement('span'), ago = document.createElement('span');
  side.className = 'side';
  mine.className = 'mine';
  mine.hidden = true;
  mine.append(svg('', THUMB), Object.assign(document.createElement('span'), { className: 'sr' }));
  ago.className = 'ago';
  side.append(mine, ago);
  line.append(words, side);
  open.append(cover, line);
  li.append(open);
  return li;
};
const agoText = (seconds) => {
  const m = Math.round(seconds / 60);
  return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : Math.round(m / 60) + ' h ago';
};
// Each part on its own, so that a right-to-left name does not change the order of the others.
const showMeta = (parts) => {
  const line = parts.join(' \u00b7 ');
  if ($('meta').textContent === line) return;
  $('meta').replaceChildren(...parts.flatMap((part, i) => {
    const one = document.createElement('bdi');
    one.textContent = part;
    return i ? [' \u00b7 ', one] : [one];
  }));
};
// A song that is already listed keeps its row: its picture is not loaded again, and only new rows fade in.
const showSongs = (box, list, side) => {
  const ol = $(box).querySelector('ol'), before = [...ol.children];
  $(box).hidden = !list.length;
  const rows = list.map((song) => {
    const key = JSON.stringify([song.id, song.title, song.artist, song.src]);
    const at = before.findIndex((li) => li.dataset.key === key);
    const li = at < 0 ? songLine(song) : before.splice(at, 1)[0];
    li.dataset.key = key;
    li.data = { ...song, where: box };
    const when = side(song), ago = li.querySelector('.ago');
    if (ago.textContent !== when) ago.textContent = when;
    // The song on now shows that there is more behind a tap.
    if (box === 'now' && !li.querySelector('.dots')) li.querySelector('.side').append(svg('dots', 'M5 10.200a1.800 1.800 0 1 0 0 3.600 1.800 1.800 0 0 0 0-3.600zm7 0a1.800 1.800 0 1 0 0 3.600 1.800 1.800 0 0 0 0-3.600zm7 0a1.800 1.800 0 1 0 0 3.600 1.800 1.800 0 0 0 0-3.600z'));
    paintRow(li);
    return li;
  });
  if (rows.length !== ol.children.length || rows.some((li, i) => li !== ol.children[i])) ol.replaceChildren(...rows);
};
const withCover = (song) => ({ ...song, src: song.cover ? base + '.cover?c=' + encodeURIComponent(song.cover) : '' });
const tick = () => {
  countdown();
  if (synced.length) follow(elapsedNow());
  const has = live && clock.length > 0;
  root.classList.toggle('timed', has);
  if (!has) return;
  const at = Math.min(clock.length, clock.elapsed + (performance.now() - clock.at) / 1000);
  $('done').setAttribute('stroke-dashoffset', String(100 - (at / clock.length) * 100));
  text('pos', clockText(at));
  text('rem', '-' + clockText(clock.length - at));
};
setInterval(tick, 500);

// One look at a time, each with a limit: on a dying connection they would pile up. Asked for again meanwhile: one more.
let looking = false, lookAgain = false, misses = 0, run = '';
const refresh = async () => {
  if (looking) { lookAgain = true; return; }
  looking = true;
  const abort = new AbortController(), late = setTimeout(() => abort.abort(), 10000);
  try {
    const r = await fetch(base + '.json', { cache: 'no-store', signal: abort.signal });
    if (!r.ok) throw new Error();
    const s = await r.json();
    const restarted = Boolean(run && s.run && run !== s.run), back = misses > 0 || restarted;
    run = s.run || '';
    misses = 0;
    const was = live;
    live = Boolean(s.live);
    clock = { elapsed: Number(s.elapsed) || 0, length: Number(s.length) || 0, at: performance.now() };
    const before = startsAt;
    startsAt = typeof s.startsIn === 'number' ? performance.now() + s.startsIn * 1000 : 0;
    if (Math.abs(startsAt - before) > 2000) {
      asked = false;
      if (startsAt) text('when', new Date(Date.now() + s.startsIn * 1000).toLocaleString(undefined, { weekday: 'long', hour: 'numeric', minute: '2-digit', day: 'numeric', month: 'short' }));
    }
    showSongs('now', live && s.title ? [{ id: s.id, title: s.title, artist: s.artist, album: s.album, date: s.date, by: s.by, src: s.art ? base + '.art?t=' + encodeURIComponent(String(s.track)) : '' }] : [], () => '');
    showSongs('up-next', live ? (s.next || []).map(withCover) : [], () => '');
    showSongs('played', (s.recent || []).slice(0, 5).map(withCover), (song) => agoText(song.ago));
    $('no-songs').hidden = !['now', 'up-next', 'played'].every((id) => $(id).hidden);
    paintSheet();
    text('name', (live && s.title) || 'Live Radio');
    text('by', live && s.artist ? s.artist : '');
    text('sub', s.name && s.name.toLowerCase() !== 'radio' ? s.name : '');
    const key = s.live && s.art ? String(s.track) : '';
    if (key !== shown) {
      shown = key;
      if (key) art.src = base + '.art?t=' + encodeURIComponent(key);
      else { art.removeAttribute('src'); tint(null); }
      art.hidden = !key;
    }
    // Singles often carry the title as the album too: not said twice.
    const album = s.album && s.title && s.album.trim().toLowerCase() === s.title.trim().toLowerCase() ? '' : s.album;
    showMeta(live ? [album, shownDate(s.date)].filter(Boolean) : []);
    const newTrack = trackId !== String(s.track);
    trackId = String(s.track);
    hasLyrics = live && Boolean(s.lyrics);
    hasSynced = hasLyrics && Boolean(s.synced);
    $('lyrics-btn').hidden = !hasLyrics;
    if (!hasLyrics) closeLyrics();
    else if (lyricsOpen && lyricsFor !== String(s.track)) loadLyrics(String(s.track));
    text('note', live ? '' : offAir());
    text('status', live ? (s.listeners === 1 ? '1 listening' : s.listeners + ' listening') : 'Off air');
    if (!live && was && wanted) { detach(); tries = 0; text('msg', 'The stream stopped. Waiting for it to start again...'); }
    // The server is back after it could not be reached: no need to sit out the rest of a long wait.
    if (back && live && wanted && timer) { clearTimeout(timer); timer = 0; tries = 0; }
    // After a crash the browser may not notice that the old connection is dead: connect anew when the music runs out.
    if (restarted && live && wanted && audio.getAttribute('src')) { if (stall) { tries = 0; retry(); } else movedAt = performance.now(); }
    if (live && wanted && !hearing && !timer && !audio.getAttribute('src')) connect();
    raise(newTrack);
    if (navigator.mediaSession && lastTrack !== (live ? s.track + ':' + Boolean(s.art) : '')) {
      lastTrack = live ? s.track + ':' + Boolean(s.art) : '';
      navigator.mediaSession.metadata = live ? new MediaMetadata({ title: s.title || 'Live Radio', artist: s.artist || 'Live Radio', album: s.album || '', artwork: s.art ? [{ src: base + '.art?t=' + s.track }] : [] }) : null;
    }
  } catch {
    // One failed look says nothing about the music, which comes over its own connection: what was known stays true.
    misses += 1;
    if (!hearing || misses > 1) text('status', 'Cannot reach the stream');
  }
  clearTimeout(late);
  looking = false;
  sync();
  tick();
  if (lookAgain) { lookAgain = false; refresh(); }
};
refresh();
setInterval(refresh, 5000);

// ---- screens: player, playlist and chat side by side. Swiping is the browser's own scrolling with snap points; the tabs
// below scroll to a screen and show which one is in view. ----
const CHAT = 2;
const screens = $('screens'), tabs = [...$('tabs').children];
let screen = 0, aim = -1, chatSeen = false;
const markChat = (on) => {
  tabs[CHAT].classList.toggle('new', on);
  if (on) tabs[CHAT].setAttribute('aria-label', 'Chat, new messages'); else tabs[CHAT].removeAttribute('aria-label');
};
const showTab = (i) => {
  screen = i;
  tabs.forEach((tab, n) => { if (n === i) tab.setAttribute('aria-current', 'true'); else tab.removeAttribute('aria-current'); });
  document.body.classList.toggle('small', i > 0);
  if (i === CHAT) markChat(false);
};
// On the way to a tapped tab the screens passed do not count, or the tab and the play button would jump back first.
tabs.forEach((tab, i) => tab.addEventListener('click', () => { aim = i; screens.scrollLeft = i * screens.clientWidth; showTab(i); }));
for (const type of ['pointerdown', 'wheel', 'scrollend']) screens.addEventListener(type, () => { aim = -1; }, { passive: true });
let width = screens.clientWidth;
screens.addEventListener('scroll', () => {
  if (screens.clientWidth !== width) return; // turning the phone: not a swipe
  const i = Math.round(screens.scrollLeft / (width || 1));
  if (aim >= 0 && i !== aim) return;
  aim = -1;
  if (i !== screen && tabs[i]) showTab(i);
});
// Turned or resized: stay on the same screen.
addEventListener('resize', () => { width = screens.clientWidth; screens.scrollTo?.({ left: screen * width, behavior: 'instant' }); });

// ---- together: nickname, who is here, reactions, chat and requests. One event stream in, one address to send to. ----
const store = { get: (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };
// Volume. On an iPhone or iPad a page cannot set it (only the buttons of the device can), so there is no bar there.
const bar = $('volume'), mute = $('mute');
let loud = Number(store.get('volume'));
if (!(loud > 0 && loud <= 1)) loud = 1;
const settable = () => {
  if (/iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) return false;
  audio.volume = 0.5;
  return audio.volume === 0.5;
};
// The ear hears steps, not amplitude: squared, the middle of the bar sounds about half as loud.
const setVolume = (v) => {
  bar.value = String(v);
  audio.volume = v * v;
  bar.style.setProperty('--v', v * 100 + '%');
  bar.setAttribute('aria-valuetext', v ? Math.round(v * 100) + '%' : 'Muted');
  mute.classList.toggle('off', !v);
  mute.setAttribute('aria-label', v ? 'Mute' : 'Unmute');
};
// Silence is not remembered: who comes back to a silent page would think that the stream is broken.
const pickVolume = (v) => {
  if (v) { loud = v; store.set('volume', String(v)); }
  setVolume(v);
};
// Kept on release only: dragged down to silence, the speaker button goes back to where the drag began.
bar.addEventListener('input', () => { $('vol').classList.remove('glide'); setVolume(Number(bar.value)); });
bar.addEventListener('change', () => pickVolume(Number(bar.value)));
// Dragging is fine-grained; the arrow keys take steps you can hear.
bar.addEventListener('keydown', (e) => {
  const way = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key];
  if (!way) return;
  e.preventDefault();
  pickVolume(Math.min(1, Math.max(0, Math.round((Number(bar.value) + way * 0.05) * 100) / 100)));
});
mute.addEventListener('click', () => { $('vol').classList.add('glide'); setVolume(Number(bar.value) ? 0 : loud); });
$('vol').hidden = !settable();
if (!$('vol').hidden) setVolume(loud);

let me = store.get('listenerKey');
if (!/^[0-9a-f]{32}$/.test(me)) {
  me = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
  store.set('listenerKey', me);
}
const ANSWERS = { waiting: 'Waiting for the host', downloading: 'On its way', added: 'Added', declined: 'Not this time', failed: 'Did not work' };
const el = (tag, value, cls) => { const n = document.createElement(tag); n.textContent = value; if (cls) n.className = cls; return n; };
const say = async (type, value, more) => {
  try {
    const r = await fetch(base + '.say', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ k: me, type, text: value, ...more }) });
    if (r.ok) return '';
    return (await r.json()).error || 'That did not work. Try again.';
  } catch { return 'Could not send. Try again.'; }
};
const sendForm = (form, field, problem, type, done) => {
  let busy = false;
  $(form).addEventListener('submit', async (e) => {
    e.preventDefault();
    const value = $(field).value.trim();
    if (!value || busy) return;
    busy = true;
    const why = await say(type, value);
    busy = false;
    text(problem, why);
    if (!why) done(value);
  });
};
let naming = false, restored = false;
const showNaming = (on) => {
  naming = on;
  $('name-form').hidden = !on;
  $('rename').setAttribute('aria-expanded', String(on));
  if (on) $('nick').focus();
};
$('rename').addEventListener('click', () => showNaming(!naming));
$('here').addEventListener('click', () => $('here').setAttribute('aria-expanded', String($('here').getAttribute('aria-expanded') !== 'true')));
sendForm('name-form', 'nick', 'name-problem', 'name', (value) => { store.set('nickname', value); showNaming(false); $('rename').focus(); });
sendForm('chat-form', 'line', 'chat-problem', 'chat', () => { $('line').value = ''; });
sendForm('ask-form', 'song', 'ask-problem', 'request', () => { $('song').value = ''; });

const showRoom = (s) => {
  $('party').hidden = false;
  $('no-party').hidden = true;
  buttons.forEach((b) => { b.disabled = false; });
  connected = true;
  ratingsOn = s.ratings !== false;
  paintSheet();
  const total = s.people.length + s.guests, guests = Math.max(0, s.guests - (s.you.named ? 0 : 1));
  const names = s.people.filter((name) => name !== s.you.name).concat(guests ? guests + (guests === 1 ? ' guest' : ' guests') : []);
  text('count', total > 1 ? total + ' here now' : 'Here now');
  // Each name on its own, so that a right-to-left one does not change the order of the others.
  $('names').replaceChildren(names.length ? 'You' : 'Just you so far', ...names.flatMap((name) => [', ', el('bdi', name)]));
  text('you', s.you.named ? s.you.name : 'Add name');
  $('rename').setAttribute('aria-label', 'You are ' + s.you.name + '. ' + (s.you.named ? 'Change your nickname' : 'Add name'));
  $('line').placeholder = 'Message as ' + s.you.name;
  $('chat-part').hidden = !s.chat;
  $('chat-off').hidden = s.chat;
  $('ask-part').hidden = !s.requests && !s.mine.length;
  $('ask-form').hidden = !s.requests;
  $('mine').replaceChildren(...s.mine.slice(-5).reverse().map((m) => {
    const li = document.createElement('li');
    li.append(el('span', m.text), el('span', ANSWERS[m.state] || ''));
    return li;
  }));
  // A nickname from an earlier visit is used again, once per connection.
  const before = store.get('nickname');
  if (!s.you.named && before && !restored) { restored = true; say('name', before); }
  if (!naming && !$('nick').value) $('nick').value = before;
};
const ONLY_EMOJI = /^[\\p{Extended_Pictographic}\\p{Emoji_Modifier}\\p{Regional_Indicator}\\u200d\\ufe0f ]+$/u;
const showChat = (list) => {
  const box = $('chat');
  const ids = new Set(list.map((m) => String(m.id)));
  for (const li of [...box.children]) if (!ids.has(li.dataset.id)) li.remove();
  const have = new Set([...box.children].map((li) => li.dataset.id));
  // Only new lines are added, so a screen reader does not read the whole chat again.
  let fresh = false, own = false;
  for (const m of list) {
    if (have.has(String(m.id))) continue;
    const li = document.createElement('li');
    li.dataset.id = m.id;
    li.dataset.by = [m.kind, Boolean(m.mine), m.from].join();
    if (m.kind !== 'person') li.className = m.kind;
    if (m.mine) { li.classList.add('mine'); own = true; }
    if (m.kind === 'note') { li.append(m.text); li.dir = 'auto'; }
    else {
      const name = el('b', m.mine ? 'You' : m.from), words = el('span', m.text);
      name.dir = words.dir = 'auto';
      li.dataset.initial = [...m.from][0].toUpperCase();
      li.classList.toggle('big', m.text.length < 13 && ONLY_EMOJI.test(m.text));
      li.append(name, ' ', words);
    }
    box.append(li);
    fresh = true;
  }
  // Messages in a row from one person are one group: the name above the first, the picture beside the last.
  const all = [...box.children], joined = (i) => Boolean(all[i] && all[i - 1]) && !all[i].classList.contains('note') && all[i].dataset.by === all[i - 1].dataset.by;
  all.forEach((li, i) => { li.classList.toggle('joined', joined(i)); li.classList.toggle('ends', !joined(i + 1)); });
  if (fresh && chatSeen && screen !== CHAT) markChat(true);
  const first = !chatSeen;
  chatSeen = true;
  box.hidden = !list.length;
  $('no-chat').hidden = !box.hidden;
  if (atEnd || own) toEnd();
  else if (fresh && !first) $('newer').hidden = false;
};
// Who reads at the end stays there, also when the keyboard opens; who reads further up is not moved, only told.
let atEnd = true;
const toEnd = () => { $('chat').scrollTop = $('chat').scrollHeight; atEnd = true; $('newer').hidden = true; };
$('chat').addEventListener('scroll', () => {
  const box = $('chat');
  atEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
  if (atEnd) $('newer').hidden = true;
});
$('newer').addEventListener('click', () => { toEnd(); $('chat').focus(); });
if (window.ResizeObserver) new ResizeObserver(() => { if (atEnd) toEnd(); }).observe($('chat'));
// Pressing send keeps the field, and with it the keyboard, for the next message.
$('chat-form').querySelector('button').addEventListener('mousedown', (e) => e.preventDefault());
const EMOJI = ['\u{1F525}', '❤️', '\u{1F64C}', '\u{1F60D}', '\u{1F389}', '\u{1F44F}'];
const buttons = EMOJI.map((e, i) => {
  const b = document.createElement('button');
  b.type = 'button'; b.disabled = true; b.textContent = e;
  b.setAttribute('aria-label', 'Send ' + e);
  b.addEventListener('click', () => say('react', i));
  $('react').appendChild(b);
  return b;
});
const rise = (i, who) => {
  const box = $('floaters');
  if (!EMOJI[i] || box.children.length > 30) return;
  const up = document.createElement('div');
  up.className = 'fl';
  up.style.left = 8 + Math.random() * 78 + '%';
  up.style.setProperty('--dx', Math.round(Math.random() * 60 - 30) + 'px');
  up.textContent = EMOJI[i];
  if (who) { const tag = document.createElement('small'); tag.textContent = who; up.appendChild(tag); }
  box.appendChild(up);
  setTimeout(() => up.remove(), 3200);
};

const join = () => {
  const source = new EventSource(base + '.events?k=' + me);
  source.addEventListener('open', () => { restored = false; });
  source.addEventListener('room', (e) => showRoom(JSON.parse(e.data)));
  source.addEventListener('station', refresh); // on or off air, or another song
  source.addEventListener('ratings', (e) => { rated = JSON.parse(e.data); paintRatings(); });
  source.addEventListener('chat', (e) => showChat(JSON.parse(e.data)));
  // The browser reconnects by itself after a dropped line, but gives up after a refusal (full, or a replaced link).
  source.addEventListener('reaction', (e) => { const r = JSON.parse(e.data); rise(r.e, r.n); });
  source.addEventListener('error', () => { connected = false; paintSheet(); buttons.forEach((b) => { b.disabled = true; }); if (source.readyState === 2) { $('party').hidden = $('ask-part').hidden = true; $('no-party').hidden = false; setTimeout(join, 15000); } });
};
if (window.EventSource) join();
else text('no-party', 'Chat and reactions do not work in this browser.');

// ---- settings: options kept on this device only ----
const panel = $('settings'), gear = $('settings-btn');
const SAVED = ['volume', 'keepAwake', 'nickname', 'pref-quality', 'pref-colours', 'pref-calm', 'listenerKey'];
gear.addEventListener('click', () => {
  if (!panel.hidden) return closeDialog();
  gear.setAttribute('aria-expanded', 'true');
  openDialog(panel, $('settings-close'), gear);
});
$('settings-close').addEventListener('click', closeDialog);
panel.addEventListener('click', (e) => { if (e.target === panel) closeDialog(); });
$('keep-none').hidden = Boolean(navigator.wakeLock);

const levelChoices = [...panel.querySelectorAll('input[name=quality]')];
const showChoice = () => levelChoices.forEach((c) => { c.checked = c.value === (auto ? 'auto' : String(LEVELS[level].kbps)); });
const choose = (value) => {
  const picked = LEVELS.findIndex((l) => String(l.kbps) === value), before = level;
  auto = picked < 0;
  patience = 3 * MINUTE;
  // Automatic carries on from the level that is playing, unless nothing is: then it starts with the best.
  if (!auto || !wanted) level = Math.max(0, picked);
  showChoice();
  if (level !== before) setLevel(level, 'Changing the quality...');
};
for (const c of levelChoices) c.addEventListener('change', () => { if (c.checked) { store.set('pref-quality', c.value); choose(c.value); } });
showChoice();
setLevel(level);

const coloursBox = $('colours');
coloursBox.checked = colours;
coloursBox.addEventListener('change', () => {
  colours = coloursBox.checked;
  store.set('pref-colours', colours ? '1' : '0');
  tint(lastPalette);
});
// Reduce motion follows the phone's own setting until the listener chooses.
const systemCalm = Boolean(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const calmBox = $('calm');
const setCalm = (on) => {
  document.body.classList.toggle('calm', on);
  document.body.classList.toggle('motion', !on && systemCalm);
  calmBox.checked = on;
};
setCalm(store.get('pref-calm') ? store.get('pref-calm') === '1' : systemCalm);
calmBox.addEventListener('change', () => { store.set('pref-calm', calmBox.checked ? '1' : '0'); setCalm(calmBox.checked); });

$('forget').addEventListener('click', () => {
  try { SAVED.forEach((k) => localStorage.removeItem(k)); } catch { /* private mode */ }
  $('nick').value = '';
  if ($('awake').checked) { $('awake').checked = false; awake = false; unwake(); }
  choose('auto');
  colours = true;
  coloursBox.checked = true;
  tint(lastPalette);
  setCalm(systemCalm);
  text('forgot', 'Done. This device has forgotten your nickname and settings. Reload the page to start fresh.');
});
`;

const hash = (s: string) => `'sha256-${createHash('sha256').update(s).digest('base64')}'`;

export const LISTENER_PAGE_CSP = [
  "default-src 'none'",
  `style-src ${hash(STYLE)}`,
  `script-src ${hash(SCRIPT)}`,
  "media-src 'self'",
  "img-src 'self'",
  "connect-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

const LEVEL_OPTIONS = LEVELS.map(
  (l) =>
    `      <label class="opt"><input type="radio" name="quality" value="${l.kbps}"><span>${l.name}<small>${l.hint}</small></span></label>`,
).join('\n');

export const LISTENER_PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,interactive-widget=resizes-content">
<meta name="robots" content="noindex,nofollow">
<meta name="referrer" content="no-referrer">
<title>Live Radio</title>
<link rel="icon" href="/listen/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/listen/icon.png">
<meta name="description" content="Tap play to listen along.">
<meta property="og:type" content="website">
<meta property="og:title" content="Live Radio">
<meta property="og:description" content="Tap play to listen along.">
<meta name="twitter:card" content="summary">
<style>${STYLE}</style>
</head>
<body>
<main>
  <header><span class="badge"><span class="dot"></span><span id="status">Checking...</span></span></header>
  <div id="screens">
    <section id="s-player" class="screen" aria-label="Player">
      <div id="stage"><img id="art" alt="" hidden></div>
      <pre id="lyrics" dir="auto" tabindex="0" aria-label="Lyrics" hidden></pre>
      <div class="what">
        <p id="sub" dir="auto"></p>
        <h1 id="name" dir="auto">Live Radio</h1>
        <p id="by" dir="auto"></p>
        <p id="meta"></p>
        <p id="note"></p>
        <div id="countdown" hidden><i id="soon">Starts in</i> <b id="left" role="timer"></b><span id="when"></span></div>
        <button id="lyrics-btn" type="button" aria-expanded="false" hidden>Lyrics</button>
        <div id="vol" class="vol" role="group" aria-label="Volume" hidden>
          <button id="mute" type="button" aria-label="Mute"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.500v5a1 1 0 0 0 1 1h3l4.300 3.800a.7.7 0 0 0 1.200-.5V5.200a.7.7 0 0 0-1.200-.5L8 8.500H5a1 1 0 0 0-1 1z"/><path class="wave" d="M17 9.500l5 5M22 9.500l-5 5"/></svg></button>
          <input id="volume" type="range" min="0" max="1" step="0.01" value="1" aria-label="Volume">
          <span class="loud" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M2 9.500v5a1 1 0 0 0 1 1h3l4.300 3.800a.7.7 0 0 0 1.200-.5V5.200a.7.7 0 0 0-1.200-.5L6 8.500H3a1 1 0 0 0-1 1z"/><path class="wave" d="M15 9.200a4 4 0 0 1 0 5.600M18 6.500a8 8 0 0 1 0 11"/></svg></span>
        </div>
      </div>
    </section>
    <section id="s-list" class="screen" aria-label="Playlist">
      <div class="lists" role="group" aria-label="Songs" tabindex="0">
        <section id="now" class="songs" aria-label="Now playing" hidden><h2>Now playing</h2><ol role="list"></ol></section>
        <section id="up-next" class="songs" aria-label="Up next" hidden><h2>Up next</h2><ol role="list"></ol></section>
        <section id="played" class="songs" aria-label="Recently played" hidden><h2>Recently played</h2><ol role="list"></ol></section>
        <p id="no-songs" class="quiet"><svg id="i-note" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 3v12.5a3.5 3.5 0 1 1-2-3.16V7.4L10 9v9.5a3.5 3.5 0 1 1-2-3.16V5.4z"/></svg><b>No songs yet</b>Songs appear here once the music starts.</p>
      </div>
      <div id="ask-part" role="group" aria-label="Request a song" hidden>
        <form id="ask-form"><input id="song" aria-label="Song title or link" placeholder="Song title or link" maxlength="200" autocomplete="off"><button>Request</button></form>
        <p id="ask-problem" class="problem" role="alert"></p>
        <ul id="mine" aria-label="Your requests"></ul>
      </div>
    </section>
    <section id="s-chat" class="screen" aria-label="Chat">
      <p id="no-party" class="blank">Connecting to the chat...</p>
      <div id="party" hidden>
        <div id="who">
          <button id="here" type="button" aria-expanded="false"><small id="count"></small><span id="names"></span></button>
          <button id="rename" type="button" aria-expanded="false" aria-controls="name-form"><span id="you" dir="auto"></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 17.2V21h3.8L17.9 9.9l-3.8-3.8zM20.7 7a1 1 0 0 0 0-1.4l-2.3-2.3a1 1 0 0 0-1.4 0l-1.8 1.8 3.8 3.8z"/></svg></button>
        </div>
        <form id="name-form" hidden><input id="nick" aria-label="Nickname" placeholder="Nickname" maxlength="24" autocomplete="nickname"><button>Save</button></form>
        <p id="name-problem" class="problem" role="alert"></p>
        <div id="chat-part">
          <p id="no-chat" class="blank"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3C6.5 3 2 6.8 2 11.5c0 2.3 1.1 4.4 2.9 5.9-.1 1.2-.6 2.4-1.5 3.4 1.900 0 3.700-.6 5.100-1.600 1.100.3 2.300.5 3.500.5 5.500 0 10-3.800 10-8.500S17.500 3 12 3z"/></svg><b>Say hello</b>Everyone on this page sees what you write.</p>
          <ul id="chat" role="log" aria-label="Chat messages" tabindex="0" hidden></ul>
          <form id="chat-form"><input id="line" aria-label="Message" placeholder="Message" maxlength="280" autocomplete="off" enterkeyhint="send"><button aria-label="Send"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg></button></form>
          <button id="newer" type="button" hidden>New messages</button>
          <p id="chat-problem" class="problem" role="alert"></p>
        </div>
        <p id="chat-off" class="blank" hidden><b>The chat is off</b>You can still send reactions.</p>
      </div>
      <div id="react" class="react" role="group" aria-label="Reactions"></div>
    </section>
  </div>
  <div id="dock">
    <div id="time">
      <span id="pos">0:00</span>
      <button id="play" type="button" aria-label="Play">
        <svg id="ring" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="47"/><circle id="done" cx="50" cy="50" r="47" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100"/></svg>
        <svg id="go" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>
        <svg id="pause" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>
      </button>
      <span id="rem">-0:00</span>
    </div>
    <p id="msg" role="status" aria-live="polite"></p>
  </div>
  <nav id="tabs" aria-label="Screens"><button type="button" aria-current="true">Player</button><button type="button">Playlist</button><button type="button">Chat</button></nav>
  <audio id="audio" preload="none"></audio>
</main>
<div id="floaters" aria-hidden="true"></div>
<div id="track" hidden>
  <section class="sheet" role="dialog" aria-modal="true" aria-labelledby="track-title">
    <div class="sheet-head"><button id="track-close" type="button" aria-label="Close">&#x2715;</button></div>
    <div id="track-cover" class="cover"></div>
    <h2 id="track-title" dir="auto"></h2>
    <p id="track-artist" dir="auto"></p>
    <p id="track-meta" dir="auto"></p>
    <p id="track-when"></p>
    <p id="track-by" dir="auto"></p>
    <div id="rate" role="group" aria-label="Rate this track" hidden><button id="like" type="button" aria-pressed="false" disabled><span>Like</span></button><button id="dislike" type="button" aria-pressed="false" disabled><span>Dislike</span></button></div>
    <p id="rate-hint" class="hint" hidden>The host sees who chose what.</p>
    <p id="rate-problem" class="problem" role="alert"></p>
  </section>
</div>
<button id="settings-btn" type="button" aria-label="Settings" aria-haspopup="dialog" aria-expanded="false" aria-controls="settings">
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.2"/><circle cx="8" cy="17" r="2.2"/></svg>
</button>
<div id="settings" hidden>
  <section class="sheet" role="dialog" aria-modal="true" aria-labelledby="settings-title">
    <div class="sheet-head"><h2 id="settings-title">Settings</h2><button id="settings-close" type="button" aria-label="Close settings">&#x2715;</button></div>
    <p class="hint">These are kept on this device only.</p>
    <h3>Listening</h3>
    <fieldset class="levels"><legend>Sound quality</legend>
      <p id="level-now" class="hint"></p>
      <label class="opt"><input type="radio" name="quality" value="auto"><span>Automatic<small>Starts with the best, and goes lower if your connection is too slow for it.</small></span></label>
${LEVEL_OPTIONS}
    </fieldset>
    <label id="keep" class="opt keep" hidden><input id="awake" type="checkbox"><span>Keep screen on<small>While you are listening, so the page is not put to sleep.</small></span></label>
    <p id="keep-none" class="hint" hidden>Keeping the screen on is not available in this browser.</p>
    <h3>Look</h3>
    <label class="opt"><input id="colours" type="checkbox"><span>Colours from the cover<small>The page takes its colours from the picture of the song.</small></span></label>
    <label class="opt"><input id="calm" type="checkbox"><span>Reduce motion<small>Less moving: no floating emoji, fades or slides. Follows your phone until you choose.</small></span></label>
    <h3>This device</h3>
    <button id="forget" type="button">Forget my nickname and settings</button>
    <p id="forgot" class="hint" role="status"></p>
  </section>
</div>
<script>${SCRIPT}</script>
</body>
</html>
`;
