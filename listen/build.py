"""Makes sherpa.js and sherpa-api.js from the npm package sherpa-onnx, which is built for Node.js only.

usage: npm pack sherpa-onnx@2.0.4, unpack it, then: python build.py PACKAGE_FOLDER"""
import re, sys
from pathlib import Path

HERE, SRC = Path(__file__).parent, Path(sys.argv[1])

# in a browser: plain path functions instead of Node's, and files kept in memory instead of on the disk
PATHS = """(typeof require==="function"?require("path"):(()=>{
const normalize=p=>{const abs=p[0]==="/",o=[];for(const x of p.split("/")){if(!x||x===".")continue;if(x===".."){if(o.length&&o[o.length-1]!=="..")o.pop();else if(!abs)o.push(x)}else o.push(x)}return(abs?"/":"")+o.join("/")||(abs?"/":".")};
const resolve=(...a)=>{let r="";for(const x of a.reverse()){if(!x)continue;r=r?x+"/"+r:x;if(x[0]==="/")break}return normalize(r[0]==="/"?r:"/"+r)};
const relative=(a,b)=>{a=resolve(a).split("/").filter(Boolean);b=resolve(b).split("/").filter(Boolean);let i=0;while(i<a.length&&a[i]===b[i])i++;return[...a.slice(i).map(()=>".."),...b.slice(i)].join("/")};
return{isAbsolute:p=>p[0]==="/",normalize,join:(...a)=>normalize(a.filter(Boolean).join("/")),dirname:p=>{const i=p.replace(/\\/+$/,"").lastIndexOf("/");return i<0?".":i===0?"/":p.slice(0,i)},basename:p=>p.replace(/\\/+$/,"").split("/").pop(),posix:{resolve,relative}}})())"""
js = (SRC / "sherpa-onnx-wasm-nodejs.js").read_text()
for old, new in (
    ('nodePath=require("path")', "nodePath=" + PATHS),
    ('if(!ENVIRONMENT_IS_NODE){throw new Error("NODERAWFS is currently only supported on Node.js environment.")}', ""),
    ("for(var _key in NODERAWFS){", "if(ENVIRONMENT_IS_NODE)for(var _key in NODERAWFS){"),
):
    assert js.count(old) == 1, old
    js = js.replace(old, new)
(HERE / "sherpa.js").write_text(js)
(HERE / "sherpa.wasm").write_bytes((SRC / "sherpa-onnx-wasm-nodejs.wasm").read_bytes())

out = ["// Made by build.py from sherpa-onnx 2.0.4 (Apache 2.0): the parts GoGoGo uses, each in its own scope so they can share a worker\n"]
for part, name in (("kws", "createKws"), ("vad", "createVad"), ("asr", "OfflineRecognizer")):
    s = (SRC / f"sherpa-onnx-{part}.js").read_text()
    s = s[: s.rindex("if (typeof process == 'object'")]  # leave out Node's exports
    out.append(f"globalThis.{name} = (() => {{\n{s}\nreturn {name};\n}})();\n")
(HERE / "sherpa-api.js").write_text("\n".join(out))
