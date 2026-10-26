import socket, select, time, sys, re
HOST='127.0.0.1'; PORT=23
DUR=float(sys.argv[1]) if len(sys.argv)>1 else 75
OUT=sys.argv[2] if len(sys.argv)>2 else 'stream.bin'
KEYS=sys.argv[3] if len(sys.argv)>3 else ''
RATE=float(sys.argv[4]) if len(sys.argv)>4 else 0  # bytes/sec read cap, 0=unlimited
DRAIN_AT=float(sys.argv[6]) if len(sys.argv)>6 else 1e9
ANSWER_CPR=(sys.argv[5]!='nocpr') if len(sys.argv)>5 else True
offlog=open(OUT+'.off','w')
keyplan=[]
for item in KEYS.split(',') if KEYS else []:
    t,c=item.split(':',1); keyplan.append((float(t), c.encode('latin-1').decode('unicode_escape').encode('latin-1')))
IAC,DO,DONT,WILL,WONT,SB,SE=255,253,254,251,252,250,240
s=socket.create_connection((HOST,PORT)); s.setblocking(False)
raw=open(OUT,'wb'); log=open(OUT+'.log','w')
t0=time.time(); buf=b''; persec={}; pending=b''; silent_since=t0; spaces=0; app=b''
def send(b):
    s.sendall(b); log.write("%.2f SEND %r\n"%(time.time()-t0,b))
while time.time()-t0<DUR:
    now=time.time()-t0
    while keyplan and keyplan[0][0]<=now:
        send(keyplan.pop(0)[1])
    r,_,_=select.select([s],[],[],0.05)
    if not r:
        continue
    if RATE and now>=DRAIN_AT: RATE=0; log.write("%.2f DRAIN\n"%now)
    d=s.recv(int(RATE*0.05) if RATE else 65536)
    if RATE: time.sleep(0.05)
    if not d: log.write("%.2f CLOSED\n"%now); break
    raw.write(d); silent_since=time.time()
    sec=int(now); persec[sec]=persec.get(sec,0)+len(d)
    data=pending+d; pending=b''; i=0; out=bytearray()
    while i<len(data):
        b=data[i]
        if b==IAC:
            if i+1>=len(data): pending=data[i:]; break
            cmd=data[i+1]
            if cmd in (DO,DONT,WILL,WONT):
                if i+2>=len(data): pending=data[i:]; break
                opt=data[i+2]
                if cmd==DO: send(bytes([IAC,WONT,opt]))
                elif cmd==WILL: send(bytes([IAC,DO,opt]))
                i+=3; continue
            if cmd==SB:
                j=data.find(bytes([IAC,SE]),i)
                if j<0: pending=data[i:]; break
                i=j+2; continue
            if cmd==IAC: out.append(255); i+=2; continue
            i+=2; continue
        out.append(b); i+=1
    app+=bytes(out); offlog.write('%.2f %d\n'%(time.time()-t0,len(app)))
    # answer cursor position / device attribute queries
    for m in re.finditer(rb'\x1b\[6n', bytes(out)):
        if ANSWER_CPR: send(b'\x1b[24;80R')
    for m in re.finditer(rb'\x1b\[(0?)c', bytes(out)):
        pass  # no DA reply (generic ANSI terminal)
    for m in re.finditer(rb'\x1b\[255;255H|\x1b\[999;999H', bytes(out)):
        pass
log.write("TOTAL %d bytes app=%d\n"%(sum(persec.values()),len(app)))
for sec in sorted(persec): log.write("%3d %6d\n"%(sec,persec[sec]))
raw.close(); log.close()
try: s.close()
except: pass
