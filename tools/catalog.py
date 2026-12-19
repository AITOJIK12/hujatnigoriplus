"""Build the mobile catalog from the default branch. Python >=3.10, no modules to install."""
from __future__ import annotations
from pathlib import Path
import hashlib
import json
import os
import re
import shutil
import subprocess
import unicodedata
from zipfile import ZipFile
from xml.etree import ElementTree as ET
from subjects import ALIASES, EXTRA, SUBJECTS

ROOT = Path(__file__).resolve().parents[1]
FORMATS = frozenset("docx doc docm dot dotx pdf rtf txt odt ods odp odg pptx ppt ppsx pps potx xls xlsx xlsm csv png jpg jpeg webp gif bmp tif tiff epub djvu zip rar 7z mp3 wav mp4 webm m4a".split())
EXCLUDE = {"app","tools","node_modules","_site","__pycache__","__macosx","tests"}
GENERAL = "Маводҳои умумӣ"
GRADE = re.compile(r"(?:(?:синфи?|синфҳои?|sinfi?|grade|class)[\s_-]*)?0?(1[01]|\d)(?:[\s_-]*(?:ум|му?|синф))?",re.I)
def clean(s):
    return " ".join(unicodedata.normalize("NFC",s).split())
def key(s):
    return re.sub(r"[\s._–—-]+"," ",re.sub(r"^\d{1,2}[\s._–—-]+","",clean(s).casefold())).strip()
def identify(folders):
    grade=5
    parts=list(folders)
    for i, part in enumerate(parts):
        match=GRADE.fullmatch(clean(part))
        if match:
            grade=int(match[1])
            if grade not in SUBJECTS: return None
            parts=parts[i+1:]
            break
    known = {key(s):s for s in SUBJECTS[grade]+EXTRA}
    known.update({key(a):b for a,b in ALIASES.items() if b in SUBJECTS[grade]})
    subject=GENERAL
    for i,part in enumerate(parts):
        if key(part) in known:
            subject=known[key(part)]
            parts=parts[:i]+parts[i+1:]
            break
    kind=clean(parts[-1]) if parts else "Мавод"
    return grade,subject,kind

def allowed(file: Path):
    return (not file.is_symlink() and file.is_file() and not file.name.startswith((".","~$","~","$~"))
            and file.suffix[1:].lower() in FORMATS and file.stat().st_size>0)
def in_commit(base):
    """Use only Git-tracked material paths. A plain unpacked folder starts empty."""
    if not (base/".git").exists():
        if os.getenv("GITHUB_ACTIONS")=="true": raise RuntimeError("Missing Git checkout")
        return frozenset()
    def git(*args):
        return subprocess.check_output(["git","-C",str(base),*args])
    head=git("rev-parse","HEAD").decode().strip()
    if os.getenv("GITHUB_ACTIONS")=="true" and head!=(os.getenv("CATALOG_SHA") or os.getenv("GITHUB_SHA")):
        raise RuntimeError("Unexpected checkout revision")
    if git("status","--porcelain","--untracked-files=no"):
        raise RuntimeError("Commit tracked changes before building")
    return frozenset(a.decode("utf-8") for a in git("ls-tree","-rz","--name-only",head).split(b"\0") if a)

def category(path):
    # Used for navigation only. Never derive the displayed file name from these labels.
    names=[
        ("calendar", ("тақвим", "таквим", "calendar")),
        ("lessons", ("нақшаи дарс","нақшаҳои дарс","накшаи дарс","конспект","нақшаи яксоат","lessons")),
        ("class", ("соати тарбияв","соатҳои тарбияв","соати тарбия","соатхои тарбия")),
        ("quiz", ("саволнома","тест","санҷиш","санчиш","озмоиш","quiz")),
        ("slides", ("презентатсия","муаррифӣ","слайд","slides")),
        ("visual", ("айёният","аёният","воситаҳои аёнӣ","visual")),
        ("events", ("сенария","чорабин","саҳнача","events")),
        ("docs", ("ҳуҷҷат","хуччат","коргузор","documents")),
    ]
    for part in [*reversed(path.parts[:-1]),path.stem]:
        word=key(part)
        for section,tags in names:
            if any(tag in word for tag in tags):return section
    suffix=path.suffix[1:].casefold()
    if suffix in {"ppt","pptx","odp","pps","ppsx","potx"}:return "slides"
    if suffix in {"jpg","jpeg","png","gif","bmp","webp","tif","tiff"}:return "visual"
    return "docs"

def discover(base: Path, tracked):
    for cur,dirs,names in os.walk(base, followlinks=False):
        d=Path(cur)
        dirs[:]=sorted(t for t in dirs if not t.startswith(".") and not (d/t).is_symlink()
                       and t.lower() not in {"__pycache__","__macosx","node_modules"}
                       and (d!=base or t.lower() not in EXCLUDE))
        info=identify(d.relative_to(base).parts)
        if info is None: continue
        for name in sorted(names):
            f=d/name
            rel=f.relative_to(base).as_posix()
            if tracked is not None and rel not in tracked: continue
            if d == base and name.casefold() == "mavodhoi_omuzgor_5-11_github.zip": continue
            if d==base and name.lower() in {"license.txt","readme.txt","requirements.txt","changelog.txt","robots.txt"}:continue
            if allowed(f): yield f, info

def extract(f, ext):
    """A short extract of body text only. Never expand archives to disk or read Office metadata."""
    if ext in ("txt","csv"):
        with f.open("rb") as fp: return fp.read(2400).decode("utf-8-sig","replace")
    if ext=="pdf" and shutil.which("pdftotext"):
        r=subprocess.run(["pdftotext","-f","1","-l","1","-enc","UTF-8",str(f.resolve()),"-"],
                         capture_output=True,timeout=6,check=True)
        return r.stdout[:3000].decode("utf-8","ignore")
    xml={"docx":"word/document.xml","pptx":"ppt/slides/slide1.xml","xlsx":"xl/sharedStrings.xml",
         "odt":"content.xml","ods":"content.xml","odp":"content.xml"}.get(ext)
    if not xml: return ""
    with ZipFile(f) as z:
        item=z.getinfo(xml)
        if item.file_size>4_000_000 or item.flag_bits & 1: return ""
        data=z.read(item)
    if b"<!DOCTYPE" in data.upper() or b"<!ENTITY" in data.upper(): return ""
    doc=ET.fromstring(data)
    if ext=="xlsx": return "\n".join(n.text for n in doc.iter() if n.tag.endswith("}t") and n.text)
    paras=[]
    # Respect paragraphs outside tables so partial column labels don't run together.
    text_root=doc
    if ext=="docx":
        text_root=next((node for node in doc if node.tag.endswith("}body")),doc)
    for part in (text_root if ext=="docx" else text_root.iter()):
        if not part.tag.endswith(("}p","}h")): continue
        if ext in ("docx","pptx"):
            line="".join(n.text or "" for n in part.iter() if n.tag.endswith("}t"))
        else: line="".join(part.itertext())
        if clean(line): paras.append(clean(line))
        if len(paras)>20:break
    return "\n".join(paras)
def snippet(f,ext):
    try:
        lines=[clean(line) for line in extract(f,ext).splitlines() if clean(line)]
        lines=[s for s in lines if s.casefold()!=clean(f.stem).casefold() and '____' not in s]
        short="\n".join(lines)
        limit=min(315,max(1,len(short)*2//3))
        if len(short)<25: return ""
        if len(short)>limit:
            part=short[:limit]
            cut=part.rfind("\n")
            if cut<limit*.60:cut=max(cut,part.rfind(". ")+1,part.rfind("? ")+1)
            short=part[:cut].strip() if cut>limit*.66 else part.rsplit(" ",1)[0].rstrip("., ")+"…"
        return short
    except Exception:
        # An encrypted document or a damaged preview must not break the whole catalog.
        return ""
def encode(obj):return json.dumps(obj,ensure_ascii=False,separators=(",",":"),sort_keys=True).encode("utf-8")
def digest(data):return hashlib.sha256(data).hexdigest()
def build(base, extracts=True, tracked=None):
    grouped={n:[] for n in SUBJECTS}
    for f,(grade,sub,kind) in discover(base,tracked):grouped[grade].append((f,sub,kind))
    result=[];log=[]
    for grade,subjects in SUBJECTS.items():
        candidates=grouped[grade]
        used={s for _,s,_ in candidates}
        missing=[s for s in subjects if s not in used]
        count=len(subjects)-len(missing)
        line=f"Синфи {grade} — {len(candidates)} мавод. Дар {count} аз {len(subjects)} фан мавод ҳаст."
        if missing and count:line+="\n\nБе мавод — "+", ".join(missing)+"."
        if GENERAL in used:line+="\n\nБе фан — "+str(sum(s==GENERAL for _,s,_ in candidates))+" мавод."
        log.append(line)
        documents=[]
        for f,subject,kind in candidates:
            relative=f.relative_to(base).as_posix()
            identity=digest(relative.encode())[:32]
            ext=f.suffix[1:].lower()
            with f.open("rb") as stream:
                hashobj=hashlib.sha256()
                for block in iter(lambda:stream.read(512*1024),b""):hashobj.update(block)
            docs={"id":identity,"title":f.name,"path":relative,"root":relative.split("/")[0],"section":category(f.relative_to(base)),"subject":subject,
                  "kind":kind,"ext":ext.upper(),"bytes":f.stat().st_size,
                  "rev":hashobj.hexdigest()[:24],"excerpt":snippet(f,ext) if extracts else ""}
            documents.append(docs)
        order={"Нақшаҳои дарсӣ":0,"Варақаҳои корӣ":1,"Санҷишҳо":2}
        documents.sort(key=lambda m:(order.get(m['kind'],3),m['title'].casefold(),m['id']))
        result.append({"grade":grade,"subjects":subjects,"extra":EXTRA,"items":documents})
    return {"schema":3,"grades":result},"\n\n".join(log)

def main():
    catalog,log=build(ROOT,os.getenv("SHOW_EXCERPTS","1")!="0",in_commit(ROOT))
    dest=ROOT/"_site"
    if dest.is_symlink(): raise RuntimeError("Invalid build path")
    if dest.exists(): shutil.rmtree(dest)
    dest.mkdir()
    # Only explicitly approved web assets enter the public artifact.
    for name in ("index.html","style.css","app.js","media/400.woff","media/700.woff",
                 "media/icons.png","media/FONT-LICENSE.txt","media/ICON-LICENSE.txt"):
        target=dest/name;target.parent.mkdir(exist_ok=True)
        src=ROOT/"app"/name
        if src.is_symlink() or not src.resolve().is_relative_to((ROOT/"app").resolve()):
            raise ValueError(name)
        shutil.copyfile(src,target)
    payload=encode(catalog)
    (dest/"catalog.json").write_bytes(payload)
    (dest/"version.json").write_bytes(encode({"v":digest(payload)}))
    print(log)
    if os.getenv("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"],"a",encoding="utf-8") as fp:fp.write("## Феҳристи маводҳо\n\n"+log+"\n")
if __name__=="__main__":main()
