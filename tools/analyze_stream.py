import re,sys,collections
data=open(sys.argv[1],'rb').read()
# strip telnet IAC
out=bytearray(); i=0
while i<len(data):
    if data[i]==255 and i+1<len(data):
        if data[i+1]==255: out.append(255); i+=2; continue
        if data[i+1]==250:
            j=data.find(b'\xff\xf0',i); i=(j+2) if j>=0 else len(data); continue
        if data[i+1] in (251,252,253,254): i+=3; continue
        i+=2; continue
    out.append(data[i]); i+=1
app=bytes(out)
print("app bytes",len(app))
# phases: find menu text
for pat in [b'Login',b'New User',b'Forgot',b'Username']:
    k=app.find(pat); print(pat, 'first at offset', k)
# tokenize
tok=re.compile(rb'\x1b\[([0-9;?]*)([A-Za-z@])|([^\x1b]+)|(\x1b.)')
rowbytes=collections.Counter(); kinds=collections.Counter(); cur_row=None; cups=0; sgrs=0
start=int(sys.argv[2]) if len(sys.argv)>2 else 0
for m in tok.finditer(app[start:]):
    seg=m.group(0); n=len(seg)
    if m.group(2):
        f=m.group(2)
        if f in b'Hf':
            p=m.group(1).split(b';'); 
            try: cur_row=int(p[0] or 1)
            except: cur_row=None
            kinds['CUP']+=n; cups+=1
        elif f==b'm': kinds['SGR']+=n; sgrs+=1
        else: kinds['other-csi:'+f.decode()]+=n
    elif m.group(3): kinds['text']+=n
    else: kinds['esc-other']+=n
    rowbytes[cur_row]+=n
tot=sum(kinds.values())
print("bytes by kind:",{k:(v,round(100*v/tot,1)) for k,v in kinds.most_common()})
print("CUP count",cups,"SGR count",sgrs)
print("bytes by row (top 12):",[(r,v,round(100*v/tot,1)) for r,v in rowbytes.most_common(12)])
