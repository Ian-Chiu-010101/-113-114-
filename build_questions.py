#!/usr/bin/env python3
# -*- coding: utf-8 -*-

"""Build questions.json from raw PDFs.

Usage:
  python scripts/build_questions.py --out data/questions.json --q 113-1.pdf --a 113-1 答案.pdf ...

Note:
- This script assumes the PDF text is extractable (not pure scanned images).
- It supports the same answer-note patterns seen in your uploaded files:
  - '#': special scoring / multiple accepted answers
  - notes like '第69題一律給分', '第7題答B或C或BC者均給分', '第15題除未作答者不給分外，其餘均給分'
"""
import argparse, os, re, json, datetime
from pypdf import PdfReader

def pdf_text(path):
    reader = PdfReader(path)
    return "\n".join([(p.extract_text() or "") for p in reader.pages])

def parse_questions_line_start_sequence(text, expected=80):
    text=text.replace("\r","\n")
    trans=str.maketrans({"Ａ":"A","Ｂ":"B","Ｃ":"C","Ｄ":"D"})
    text=text.translate(trans)
    pat=re.compile(r'^\s*(\d{1,3})\.\s*', re.M)
    matches=list(pat.finditer(text))
    occ={}
    for m in matches:
        n=int(m.group(1))
        if 1<=n<=expected:
            occ.setdefault(n, []).append(m)
    markers=[]
    prev_pos=-1
    for q in range(1, expected+1):
        lst=occ.get(q, [])
        pick=None
        for m in lst:
            if m.start()>prev_pos:
                pick=m; break
        if not pick:
            break
        markers.append((q, pick.start(), pick.end()))
        prev_pos=pick.start()
    qs=[]
    for i,(q,s,e) in enumerate(markers):
        body_start=e
        body_end=markers[i+1][1] if i+1<len(markers) else len(text)
        body=text[body_start:body_end].strip()
        oms=list(re.finditer(r'(?m)^\s*([ABCD])[\.．]\s*', body))
        if oms:
            stem=body[:oms[0].start()].strip()
            options={}
            for j,om in enumerate(oms):
                opt=om.group(1)
                ostart=om.end()
                oend=oms[j+1].start() if j+1<len(oms) else len(body)
                options[opt]=body[ostart:oend].strip()
        else:
            stem=body; options={}
        qs.append({"qnum":q,"stem":stem,"options":options})
    if len(qs)!=expected:
        raise ValueError(f"Parsed {len(qs)} questions (expected {expected}). PDF format may differ.")
    return qs

def parse_notes_for_special_answers(atext):
    trans=str.maketrans({"Ａ":"A","Ｂ":"B","Ｃ":"C","Ｄ":"D"})
    t=atext.translate(trans)
    t2=re.sub(r'\s+',' ', t)
    notes={}
    for m in re.finditer(r'第\s*(\d+)\s*題(.*?)(?=第\s*\d+\s*題|$)', t2):
        q=int(m.group(1))
        seg=m.group(2)
        if "一律給分" in seg or "其餘均給分" in seg:
            notes[q]=["A","B","C","D"]
        if "答" in seg:
            seg2=seg.split("答",1)[1].split("者",1)[0]
            opts=re.findall(r'[ABCD]', seg2)
            if opts:
                notes[q]=sorted(set(opts), key=lambda x:"ABCD".index(x))
    return notes

def parse_answer_key(atext, expected=80):
    trans=str.maketrans({"Ａ":"A","Ｂ":"B","Ｃ":"C","Ｄ":"D","＃":"#"})
    t=atext.translate(trans)
    tokens=[]
    for line in t.splitlines():
        if "答案" in line:
            after=line.split("答案",1)[1]
            found=re.findall(r'[ABCD#]', after)
            if len(found)>=10:
                tokens += found
    if len(tokens)>expected:
        tokens=tokens[:expected]
    if len(tokens)<expected:
        m=re.search(r'答案(.+?)(備|$)', t, flags=re.S)
        if m:
            tokens=re.findall(r'[ABCD#]', m.group(1))[:expected]
    if len(tokens)!=expected:
        raise ValueError(f"Parsed {len(tokens)} answer tokens (expected {expected}).")
    notes=parse_notes_for_special_answers(atext)
    answers=[]
    for i in range(1, expected+1):
        tok=tokens[i-1]
        if tok in "ABCD":
            answers.append({"qnum":i,"accepted":[tok],"special":False})
        elif tok=="#":
            answers.append({"qnum":i,"accepted":notes.get(i,[]),"special":True})
        else:
            answers.append({"qnum":i,"accepted":notes.get(i,[]),"special":True})
    return answers

def extract_exam_meta(qtext, label):
    year=None; session=None; code="3302"
    m=re.search(r'(\d{3})\s*年', qtext)
    if m: year=int(m.group(1))
    if "第一次" in qtext: session="1"
    elif "第二次" in qtext: session="2"
    return {"year":year,"session":session,"code":code,"name":label}

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--out', required=True)
    ap.add_argument('--label', required=True, help='exam label, e.g. 113-1')
    ap.add_argument('--q', required=True, help='question pdf')
    ap.add_argument('--a', required=True, help='answer pdf')
    args=ap.parse_args()

    qtext=pdf_text(args.q)
    atext=pdf_text(args.a)

    meta=extract_exam_meta(qtext, args.label)
    qs=parse_questions_line_start_sequence(qtext, expected=80)
    ans=parse_answer_key(atext, expected=80)
    amap={x["qnum"]:x for x in ans}

    merged=[]
    for q in qs:
        qnum=q["qnum"]
        a=amap[qnum]
        merged.append({
            "id": f"{meta['year']}-{meta.get('session','')}-{qnum}",
            "exam": args.label,
            "year": meta["year"],
            "session": meta.get("session"),
            "qnum": qnum,
            "stem": q["stem"],
            "options": q["options"],
            "accepted": a["accepted"],
            "special": a["special"],
            "source": {"question_pdf": os.path.basename(args.q), "answer_pdf": os.path.basename(args.a)}
        })

    out = {
        "meta": {
            "generated_at": datetime.datetime.now().isoformat(),
            "count": len(merged),
            "exam": args.label
        },
        "questions": merged
    }
    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    with open(args.out, 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, indent=2)

if __name__ == '__main__':
    main()
