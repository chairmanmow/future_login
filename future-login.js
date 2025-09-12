
// future-login.js
try { log(LOG_DEBUG,'future-login top-level start'); } catch(e) {}
// Minimal state-driven login module skeleton for Synchronet
// Focus: Core logic and state transitions (no advanced UI yet)
// Will be extended with frames/visuals later.

load('sbbsdefs.js');
load('frame.js');
log("LOADING FUTURELOGIN MODULE 2");
var CanvasAnimations = load('/sbbs/xtrn/future-login/canvas-animations.js');
var AvatarsMod = null;
try {
    AvatarsMod = load('/sbbs/xtrn/future-login/avatars-float.js');
    try { log(LOG_DEBUG,'future-login avatars-float module loaded'); } catch(e) {}
} catch(e) { try { log(LOG_ERR,'future-login avatars-float load failed: '+e); } catch(_) {} }

(function(){
// Polyfill for environments lacking Object.assign (older Synchronet JS engines)
if(typeof Object.assign !== 'function') {
    Object.assign = function(target) {
        if(target == null) throw new TypeError('Cannot convert undefined or null to object');
        var to = Object(target);
        for(var i=1;i<arguments.length;i++){
            var src = arguments[i];
            if(src!=null){
                for(var key in src){
                    if(Object.prototype.hasOwnProperty.call(src,key)) to[key]=src[key];
                }
            }
        }
        return to;
    };
}
"use strict";

// Configuration: absolute path only (no modopts, no search)
var opts = {};
var __cfg_path = '/sbbs/xtrn/future-login/future-login.ini';
try {
    if(!file_exists(__cfg_path)) throw 'missing config '+__cfg_path;
    var f = new File(__cfg_path);
    if(!f.open('r')) throw 'cannot open '+__cfg_path;
    var raw = f.readAll().join('\n');
    f.close();
    var current=null; var lines=raw.split(/\r?\n/); var local={};
    for(var i=0;i<lines.length;i++){
        var line=lines[i].replace(/^\s+/,'').replace(/\s+$/,'');
        if(!line.length) continue;
        if(line.charAt(0)===';'||line.charAt(0)==='#') continue;
        var cpos=line.search(/[;#]/); if(cpos>0){ line=line.substring(0,cpos).replace(/\s+$/,''); }
        if(!line) continue;
        var m=line.match(/^\[(.+?)\]$/); if(m){ current=m[1]; if(!local[current]) local[current]={}; continue; }
        if(!current) continue;
        var kv=line.split(/=/); if(kv.length<2) continue;
        var k=kv.shift().trim(); var v=kv.join('=').trim();
        if(/^(true|false)$/i.test(v)) v=/^true$/i.test(v);
        else if(/^[0-9]+$/i.test(v)) v=parseInt(v,10);
        local[current][k]=v;
    }
    if(!local.future_login) throw 'missing [future_login] section';
    var anim={};
    for(var key in local.future_login){
        if(key.indexOf('animations.')===0){
            var sub=key.substr('animations.'.length); anim[sub]=local.future_login[key]; delete local.future_login[key];
        }
    }
    // Manual copy (avoid relying on native Object.assign across nodes)
    for(var __k in local.future_login) if(Object.prototype.hasOwnProperty.call(local.future_login,__k)) opts[__k]=local.future_login[__k];
    if(Object.keys(anim).length){
        opts.animations={};
        for(var __a in anim) if(Object.prototype.hasOwnProperty.call(anim,__a)) opts.animations[__a]=anim[__a];
    }
    if(opts.debug){ try{ log(LOG_DEBUG,'future-login config loaded from '+__cfg_path); }catch(e){} }
} catch(e){
    log(LOG_ERR,'future-login config error: '+e);
    return; // abort script
}
if(opts.max_attempts === undefined) opts.max_attempts = 10;
if(opts.allow_guest === undefined) opts.allow_guest = true;
if(opts.email_passwords === undefined) opts.email_passwords = true;
if(opts.confirm_email_address === undefined) opts.confirm_email_address = true;
if(opts.inactive_hangup === undefined) opts.inactive_hangup = 30;
if(opts.transparent_menu === undefined) opts.transparent_menu = true; // allow menu to overlay animation
if(opts.disable_animations === undefined) opts.disable_animations = false; // test aid: set true to skip animations

// Adjust inactivity (mirrors logic in stock login)
try {
    if(opts.inactive_hangup && opts.inactive_hangup < console.max_socket_inactivity && !(console.autoterm&(USER_ANSI|USER_PETSCII|USER_UTF8)))
        console.max_socket_inactivity = opts.inactive_hangup;
} catch(e){}

var STATE = {
    MENU: 'menu',
    USERNAME: 'username',
    PASSWORD: 'password',
    SIGNUP: 'signup',
    FORGOT: 'forgot',
    GUEST: 'guest',
    EXIT: 'exit',
    DONE: 'done'
};

// Unified password prompt (mirrors stock login formatting)
var PASSWORD_PROMPT = '\x01n\x01c\x01hPassword: \x01w';

function FutureLogin(){
    this.state = STATE.MENU;
    this.username = '';
    this.attempts = 0;
    this.done = false;
    this.lastStatus = '';
    this.debug = opts.debug === true; // enable with future_login: debug=true
    // Frame references
    this.rootFrame = null;      // full-screen manager
    this.canvasFrame = null;    // optional full overlay (future animations)
    this.menuFrame = null;      // menu / output
    this.promptFrame = null;    // prompt & user input echo
    this.headerFrame = null;    // header/title frame
    this.headerSepFrame = null; // separator line below header
    this._initFrames();
    this.animMgr = null;
    this._initAnimations();
    this._lastMenuDraw = 0;
    this._lastStatusShown = '';
    // Input handling parameters
    this.inputPollMs = (opts.input_poll_ms && opts.input_poll_ms>0)? opts.input_poll_ms : 5; // mswait between loop iterations
    // Enhanced menu metadata
    this.menuItems = [
        { label:'Login',           state:STATE.USERNAME, hotkey:'L', hotkeys:['1','l','L'] },
        { label:'New User',        state:STATE.SIGNUP,hotkey:'N',   hotkeys:['2','n','N'] },
        { label:'Forgot Password', state:STATE.FORGOT,hotkey:'F',   hotkeys:['3','f','F'] },
        { label:'Guest Login',     state:STATE.GUEST,  hotkey:'G',  hotkeys:['4','g','G'] },
        { label:'Exit',            state:STATE.EXIT,  hotkey:'X',   hotkeys:['5','q','Q','x','X','e','E'] }
    ];
    this.menuIndex = 0;
    this._lastMenuIndexDrawn = -1;
    this._mouseEnabled = false;
    this._debugKeys = true;
    this._pendingEsc = null; // no longer used with immediate parsing (kept for safety)
    this._hotspotsRegistered = false;
}

// --- Input Helpers ------------------------------------------------------
// Read a single key or arrow sequence for the menu. Returns a normalized token:
// 'UP','DOWN','LEFT','RIGHT','ESC','ENTER','CHAR:<c>' or null
FutureLogin.prototype._readMenuInput = function(){
    try{
        var k = console.inkey(K_NOECHO|K_NOSPIN,60);
        if(k) {
            log('future-login key='+JSON.stringify(k));
            this._applyMenuInput(k);
            this._updateState();
        }
    } catch (err){
        log('ERR Read menu input' + JSON.stringify(err));
    }

};

/*
        case KEY_LEFT:  this.moveSelection(-1, 0); return true;
        case KEY_RIGHT: this.moveSelection( 1, 0); return true;
        case KEY_UP:    this.moveSelection( 0,-1); return true;
        case KEY_DOWN:  this.moveSelection( 0, 1); return true;
        case '\r': // ENTER
            this.openSelection();
            return true;
        case '\x1B': // ESC: up a level (if possible)
            if (this.stack.length > 1) {
                this.changeFolder(null, { direction: 'up' });
                if (this.folderChanged) {
                    this.folderChanged = false;
                    this.drawFolder();
                }
            }
            return true;
*/

// Apply a menu input token; mutates state/menuIndex as needed
FutureLogin.prototype._applyMenuInput = function(key){
    if(!key) return;
    switch(key){
        case KEY_UP:
            this.menuIndex=(this.menuIndex+this.menuItems.length-1)%this.menuItems.length;
            this._renderMenu(); return;
        case KEY_DOWN:
            this.menuIndex=(this.menuIndex+1)%this.menuItems.length;
            this._renderMenu(); return;
        case '\x1B':  // ESCAPE KEY
            this.state=STATE.EXIT; return;
        case '\r':
            var sel=this.menuItems[this.menuIndex]; this.state=sel.state; return;
        default:
            var ch=key;
            // Hotkeys scan
            for(var i=0;i<this.menuItems.length;i++){
                var it=this.menuItems[i];
                for(var h=0; h<it.hotkeys.length; h++){
                    if(ch===it.hotkeys[h]){ this.menuIndex=i; this.state=it.state; return; }
                }
            }
        }
    }

// Optional explicit module reference nulling (mostly symbolic in this runtime)
FutureLogin.prototype._releaseModules = function(){
    try { CanvasAnimations = null; } catch(e){}
    try { AvatarsMod = null; } catch(e){}
};

// Centralized cleanup to free frames, animations, timers, references.
FutureLogin.prototype.cleanupAndExit = function(reason){
    // Idempotent guard
    if(this._cleaned) return; this._cleaned=true;
    try { if(this.debug) log(LOG_DEBUG,'future-login cleanup start reason='+(reason||'')); } catch(e){}
    // Stop animation manager & underlying timer events
    try { if(this.animMgr){ try { this.animMgr.dispose(); } catch(e){} } } catch(e){}
    // Close frames explicitly (prompt first, then others)
    try { this._closeFrames(); } catch(e){}
    // Null out heavy references to encourage GC in JS runtime
    try { this.animMgr=null; } catch(e){}
    try { this.rootFrame=this.canvasFrame=this.menuFrame=this.promptFrame=null; } catch(e){}
    try { if(this.debug) log(LOG_DEBUG,'future-login cleanup complete'); } catch(e){}
    try { this._timer = null; } catch(e){}
};

FutureLogin.prototype._status = function(msg){ this.lastStatus = msg||''; };
FutureLogin.prototype._dbg = function(msg){ log(LOG_DEBUG,'future-login '+msg); };
FutureLogin.prototype._updatePrompt = function(){ /* placeholder for future frame redraw */ };
FutureLogin.prototype._getPrompt = function(prompt, max){
    if(!this.promptFrame){
        console.print('\r\n'+prompt);
        var raw = console.getstr(max||40, K_UPRLWR|K_EDIT|K_LINE|K_AUTODEL);
        if(console.aborted) return null;
        return truncsp(raw||'');
    }
    var f = this.promptFrame;
    f.clear();
    var text = prompt;
    if(text.length > f.width) text = text.substr(0,f.width);
    f.gotoxy(1,1); f.putmsg(text);
    f.gotoxy(text.length+1,1);
    f.cycle();
    console.gotoxy(f.x+text.length, f.y); // ensure cursor visually aligns
    var s = console.getstr(max||40, K_UPRLWR|K_EDIT|K_LINE|K_AUTODEL);
    if(console.aborted) return null;
    return truncsp(s||'');
};
FutureLogin.prototype._initFrames = function(){
    try {
        // Simple: cap at 80x25 anchored top-left. If that fails, fallback to full terminal size.
        var maxW = 80, maxH = 25;
        var termW = console.screen_columns, termH = console.screen_rows;
        var rw = Math.min(termW, maxW);
        var rh = Math.min(termH, maxH);
        try {
            this.rootFrame = new Frame(1,1,rw,rh,BG_BLACK|LIGHTGRAY);
            this.rootFrame.open();
            if(!this.rootFrame.width || !this.rootFrame.height) throw 'bad dims';
        } catch(inner) {
            // Fallback: full screen
            this.rootFrame = new Frame(1,1,termW,termH,BG_BLACK|LIGHTGRAY);
            this.rootFrame.open();
        }
    // Canvas frame (full overlay inside root)
    this.canvasFrame = new Frame(1,1,this.rootFrame.width,this.rootFrame.height,BG_BLACK|LIGHTGRAY,this.rootFrame);
        this.canvasFrame.open();
    // Header frame (single line)
    var mw = 38; // baseline width
    this.headerFrame = new Frame(2,2,mw,1,BG_BLACK|WHITE,this.canvasFrame);
        if(opts.transparent_menu) try{ this.headerFrame.transparent=true; }catch(_h){}
        this.headerFrame.open();
    // Separator frame (visual divider) at row below header before menu spacer
    this.headerSepFrame = new Frame(2,3,mw,1,BG_BLACK|LIGHTGRAY,this.canvasFrame);
        if(opts.transparent_menu) try{ this.headerSepFrame.transparent=true; }catch(_hs){}
        this.headerSepFrame.open();
    // Menu frame under header (shifted an extra row for visual separation)
    // Previously y=3; now y=4 to guarantee a blank spacer row.
    var mh = 8;  // menu height
        var menuAttr = opts.transparent_menu ? WHITE : (BG_BLUE|WHITE);
    this.menuFrame = new Frame(2,4,mw,mh,menuAttr,this.canvasFrame);
    if(opts.transparent_menu) try{ this.menuFrame.transparent = true; }catch(tf){}
        this.menuFrame.open();
        // Prompt frame (beneath menu)
    this.promptFrame = new Frame(2,4+mh,mw,1,BG_CYAN|BLACK,this.canvasFrame);
        this.promptFrame.open();
    // Basic sanity: ensure frames report open dimensions (already checked earlier)
    } catch(e){
        // If frames fail, fallback silently (script still works with console prints)
    try{ log(LOG_WARNING,'future-login frames disabled: '+e); }catch(ee){}
    this.rootFrame = this.canvasFrame = this.menuFrame = this.promptFrame = this.headerFrame = this.headerSepFrame = null;
    }
};

FutureLogin.prototype._renderHeader = function(){
    if(!this.headerFrame) return;
    try{ this.headerFrame.clear(); }catch(e){}
    var t='Future Login Menu';
    if(t.length>this.headerFrame.width) t=t.substr(0,this.headerFrame.width);
    this.headerFrame.gotoxy(1,1); this.headerFrame.attr=WHITE; this.headerFrame.putmsg('\x01n\x01h'+t); this.headerFrame.cycle();
    if(this.headerSepFrame){
        try{ this.headerSepFrame.clear(); }catch(e){}
        // draw a subtle separator line (can be blank if animations desired behind)
        var sep='';
        if(!opts.transparent_menu){ sep=Array(this.headerSepFrame.width+1).join('-'); }
        else { sep=Array(this.headerSepFrame.width+1).join(' '); }
        this.headerSepFrame.gotoxy(1,1); this.headerSepFrame.attr=LIGHTGRAY; this.headerSepFrame.putmsg(sep); this.headerSepFrame.cycle();
    }
};

FutureLogin.prototype._initAnimations = function(){
    if(!this.canvasFrame) return;
    if(opts.disable_animations || (opts.animations && opts.animations.disabled===true)) { this.animMgr=null; return; }
    try {
        var cfg = opts.animations || {};
        // Normalize sequence (comma/space separated string -> array)
        var seq = cfg.sequence || [];
        if(typeof seq === 'string') seq = seq.split(/[ ,;]+/).filter(Boolean);
    var manager = new CanvasAnimations.AnimationManager(this.canvasFrame, {
                switch_interval: cfg.switch_interval || 45,
                sequence: seq,
                clear_on_switch: cfg.clear_on_switch,
                debug: cfg.debug,
                fps: cfg.fps || (cfg.min_ms_per_tick? Math.max(1, Math.floor(1000/ cfg.min_ms_per_tick)) : undefined)
        });
    manager.add('tvstatic', CanvasAnimations.TvStatic);
    manager.add('matrix',   CanvasAnimations.MatrixRain);
    manager.add('life',     CanvasAnimations.Life);
    if(AvatarsMod && AvatarsMod.AvatarsFloat) manager.add('avatars',  AvatarsMod.AvatarsFloat);
        if(cfg.start){
            manager.start(cfg.start);
            // If start is part of sequence, advance internal pointer so next pick moves forward
            if(seq && seq.length){
                var idx = seq.indexOf(cfg.start);
                if(idx>=0) manager._seqIndex = idx+1; // next in sequence
            }
        } else if(seq && seq.length){
            // Pre-start first sequence item so animation shows immediately
            manager.start(seq[0]);
            manager._seqIndex = 1; // next item next switch
        }
        this.animMgr = manager;
            // External timer (mandatory) drives animation frames & switching
            try { if(typeof Timer === 'undefined') load('event-timer.js'); } catch(_et) {}
            if(typeof Timer === 'function'){
                try {
                    this._timer = new Timer();
                    var self=this;
                    var frameMs = Math.max(1, Math.floor(1000 / manager.fps));
                    this._animFrameEvent = this._timer.addEvent(frameMs, true, function(){
                        if(self.animMgr) self.animMgr.tick();
                    }, [], this);
                    if(manager.interval > 0){
                        this._animSwitchEvent = this._timer.addEvent(manager.interval*1000, true, function(){
                            if(self.animMgr) self.animMgr.start();
                        }, [], this);
                    }
                } catch(timerErr){ try{ log(LOG_ERR,'future-login external timer setup failed: '+timerErr); }catch(_te){} }
            }
    } catch(e){ this.animMgr=null; }
};

FutureLogin.prototype._renderMenu = function(){
    if(!this.menuFrame){
        // Fallback raw console draw
        console.print('\r\n');
        for(var ri=0;ri<this.menuItems.length;ri++){
            var raw=' '+(ri+1)+') '+this.menuItems[ri].label+ (ri===this.menuIndex?' <':'');
            console.print(raw+'\r\n');
        }
        if(this.lastStatus) console.print('['+this.lastStatus+']\r\n');
        return;
    }
    var f=this.menuFrame;
    var tStart = this.debug ? system.timer : 0;
    var force = this._forceFullRedraw;
    // External timer teardown
    try {
        if(this._timer){
            try { if(this._animFrameEvent && typeof this._timer.removeEvent === 'function') this._timer.removeEvent(this._animFrameEvent); } catch(e){}
            try { if(this._animSwitchEvent && typeof this._timer.removeEvent === 'function') this._timer.removeEvent(this._animSwitchEvent); } catch(e){}
            try { if(typeof this._timer.clearEvents === 'function') this._timer.clearEvents(); } catch(e){}
            try { if(typeof this._timer.killEvents === 'function') this._timer.killEvents(); } catch(e){}
            try { if(typeof this._timer.dispose === 'function') this._timer.dispose(); } catch(e){}
        }
    } catch(e){}
    var selChanged = this._lastMenuIndexDrawn!==this.menuIndex;
    var statusChanged = this.lastStatus!==this._lastStatusShown;
    if(!force && !selChanged && !statusChanged) return;
    if(force || !this._hotspotsRegistered){
        try{ f.clear(); }catch(e){}
        console.mouse_mode = true;
        for(var li=0; li<this.menuItems.length; li++) this._drawMenuLine(li, li===this.menuIndex, true);
        this._hotspotsRegistered = true;
    } else if(selChanged){
        // Redraw only previous and new selection lines
        this._drawMenuLine(this._lastMenuIndexDrawn, false, false);
        this._drawMenuLine(this.menuIndex, true, false);
    }
    if(statusChanged || force){
        this._drawStatusLine();
    }
    f.cycle(); if(this.rootFrame) this.rootFrame.cycle();
    if(this.debug){
        try {
            var elapsed = (system.timer - tStart).toFixed(4);
            log(LOG_DEBUG,'future-login menu redraw selChanged='+selChanged+' statusChanged='+statusChanged+' full='+(force||!this._hotspotsRegistered)+' time='+elapsed+'s');
        }catch(_te){}
    }
    this._lastMenuIndexDrawn=this.menuIndex; this._lastStatusShown=this.lastStatus; this._forceFullRedraw=false;
};

FutureLogin.prototype._lineTextForIndex = function(i){
    var it=this.menuItems[i];
    var line=' '+(i+1)+') '+it.label + ' ';
    if(line.length>this.menuFrame.width) line=line.substr(0,this.menuFrame.width);
    return line;
};

FutureLogin.prototype._drawMenuLine = function(i, selected, registerHotspot){
    if(!this.menuFrame || i<0 || i>=this.menuItems.length) return;
    var f=this.menuFrame;
    var line=this._lineTextForIndex(i);
    var padded=line;
    if(!opts.transparent_menu && padded.length<f.width) padded += Array(f.width-padded.length+1).join(' ');
    // Draw using frame-relative coordinates (1-based inside frame)
    f.gotoxy(1,1+i);
    f.attr= opts.transparent_menu ? WHITE : LIGHTGRAY;
    f.putmsg(padded);
    if(selected){
        f.gotoxy(1,1+i);
        f.attr=BG_LIGHTGRAY|BLACK;
        var hl=line + (line.length<f.width && !opts.transparent_menu ? Array(f.width-line.length+1).join(' ') : '');
        f.putmsg(hl);
    }
    if(registerHotspot){
        // First attempt: simplest signature used widely in stock scripts (just the key)
            if(typeof console.add_hotspot === 'function'){
                var hotkey=this.menuItems[i].hotkey;
                // Absolute coordinates for hotspot (console.add_hotspot expects absolute screen positions for coordinate form)
                var absX = f.x; // frame's absolute left
                var absY = f.y + i; // row of this menu item
                var effectiveLen;
                if(opts.transparent_menu){
                    // Only visible characters in the (possibly truncated) line
                    effectiveLen = line.length;
                } else {
                    // Light-bar highlight fills entire frame width in opaque mode
                    effectiveLen = f.width;
                }
                // stop_x is inclusive; subtract 1 to cover exactly effectiveLen columns
                var p = {hotkey:hotkey, hungry: true, x:absX, y:absY, stop_x:absX + effectiveLen - 1};
                log('!Adding hotspot for key='+hotkey + 'params provided such as coordinates'+ JSON.stringify(p));
                try {
                    console.add_hotspot(p.hotkey, p.hungry, p.x, p.stop_x, p.y);
                } catch (err){
                    console.log('ERRROR ADDING HOTSPOT', JSON.stringify(err));
                }
            }
    }
};

FutureLogin.prototype._drawStatusLine = function(){
    if(!this.menuFrame) return;
    var f=this.menuFrame;
    // Clear existing status area
    var y=1+this.menuItems.length;
    f.gotoxy(1,y);
    var blank=Array(f.width+1).join(' ');
    f.attr= opts.transparent_menu ? WHITE : LIGHTGRAY;
    f.putmsg(blank);
    if(this.lastStatus){
        var status='['+this.lastStatus+']'; if(status.length>f.width) status=status.substr(0,f.width);
        f.gotoxy(1,y);
        var pad=status; if(pad.length<f.width) pad += Array(f.width-pad.length+1).join(' ');
        f.putmsg(pad);
    }
};

FutureLogin.prototype._closeFrames = function(){
    function safeClose(fr){ try{ if(fr) fr.close(); }catch(e){} }
    safeClose(this.promptFrame);
    safeClose(this.menuFrame);
    safeClose(this.headerFrame);
    safeClose(this.headerSepFrame);
    safeClose(this.canvasFrame);
    safeClose(this.rootFrame);
    this.promptFrame=this.menuFrame=this.headerFrame=this.headerSepFrame=this.canvasFrame=this.rootFrame=null;
};

FutureLogin.prototype._userExists = function(name){
    if(!name) return 0;
    return system.matchuser(name) || 0;
};

FutureLogin.prototype._passwordIsGood = function(name){
    // Use bbs.login imitation without side-effects: we call bbs.login and if success, user is loaded
    try {
        if(!name) return false;
    if(bbs.login(name, PASSWORD_PROMPT)) return true;
    } catch(e) { this._status('Login error'); }
    return false;
};

FutureLogin.prototype._forgotPassword = function(name){
    if(!opts.email_passwords) { this._status('Recovery disabled'); return; }
    if(!name){ this._status('No input'); return; }
    if(this._emailAcctInfo(name)) return; // _emailAcctInfo sets status itself
};


FutureLogin.prototype._emailAcctInfo = function(identifier){
    identifier = (identifier||'').trim();
    if(!identifier.length){ this._status('Nothing entered'); return false; }
    var unum = 0;
    try {
        if(identifier.indexOf('@')>-1)
            unum = system.matchuserdata(U_NETMAIL, identifier, 1); // skip sysop
        else
            unum = system.matchuser(identifier);
    } catch(e){ unum = 0; }
    if(!unum){ this._status('Unknown user'); return false; }
    var u = new User(unum);
    if((u.settings & (USER_DELETED|USER_INACTIVE))){ this._status('Inactive user'); return false; }
    if(u.is_sysop){ this._status('Sysop excluded'); return false; }
    if(!u.netmail || netaddr_type(u.netmail)!==NET_INTERNET){ this._status('No email on file'); return false; }
    var email_addr = u.netmail;
    if(opts.confirm_email_address){
        var conf = this._getPrompt('Confirm email ['+email_addr+']:', LEN_NETMAIL);
        if(conf===null){ this._status('Aborted'); return false; }
        if(conf.length && conf.toLowerCase()!==email_addr.toLowerCase()){ this._status('Mismatch'); return false; }
    }
    var mb = new MsgBase('mail');
    if(!mb.open()){ this._status('Mail base error'); return false; }
    var body = 'Account information requested on '+system.timestr()+"\r\n";
    body += 'From '+client.host_name+' ['+client.ip_address+'] via '+client.protocol+' (TCP '+client.port+')\r\n\r\n';
    body += 'Alias: '+u.alias+' (#'+u.number+')\r\n';
    body += 'Created: '+system.timestr(u.stats.firston_date)+'\r\n';
    body += 'Last on: '+system.timestr(u.stats.laston_date)+'\r\n';
    body += 'Password: '+u.security.password+'\r\n';
    var ok = mb.save_msg({ to:u.alias, to_net_addr:email_addr, to_net_type:NET_INTERNET, from:system.operator, from_ext:'1', subject:system.name+' account info' }, body);
    mb.close();
    this._status(ok? 'Password emailed':'Email failed');
    return ok;
};
FutureLogin.prototype._signUp = function(){
    // Cleanup before yielding control to stock routines
    if(bbs.newuser()) { this.cleanupAndExit('signup-success'); bbs.logon(); this.state = STATE.DONE; this.done = true; return; }
    this._status('Signup aborted');
    this.state = STATE.MENU;
};

FutureLogin.prototype._loginAsGuest = function(){
    // Cleanup before yielding control to stock routines
    if(!opts.allow_guest){ this._status('Guest disabled'); this.state = STATE.MENU; return; }
    var g = system.matchuser('guest');
    if(!g){ this._status('Guest missing'); this.state = STATE.MENU; return; }
    // Try automatic guest login (no password) first
    if(bbs.login('guest', PASSWORD_PROMPT)) { this.cleanupAndExit('guest-login'); bbs.logon(); this.state = STATE.DONE; this.done = true; return; }
    // Fallback: treat as normal username requiring password
    this.username = 'guest';
    this._status('Enter guest password');
    this.state = STATE.PASSWORD;
};

FutureLogin.prototype._exitProgram = function(){ this.state = STATE.DONE; this.done = true; };

FutureLogin.prototype._updateState = function(){
    this._dbg('state='+this.state);
    switch(this.state){
        case STATE.MENU: {
            var now = time();
            if(this.lastStatus !== this._lastStatusShown || (now - this._lastMenuDraw) >= 1){
                this._renderMenu(); this._lastMenuDraw=now; this._lastStatusShown=this.lastStatus;
            }
            break;
        }
        case STATE.USERNAME: {
            var u = this._getPrompt('Username (or #):', LEN_ALIAS);
            if(u===null || !u.length){ this.state=STATE.MENU; break; }
            if(/^\d+$/.test(u)){
                var num = parseInt(u,10); if(num>0 && num <= system.stats.total_users){ var tmp = new User(num); u = tmp.alias; }
            }
            this.username = u;
            this.state = STATE.PASSWORD;
            break;
        }
        case STATE.PASSWORD: {
            if(this._passwordIsGood(this.username)) { 
                this.cleanupAndExit('user-login');
                bbs.logon(); this.state=STATE.DONE; this.done=true; break; 
            }
            this.attempts++; this._status('Bad login');
            if(this.attempts >= opts.max_attempts){ this._status('Too many attempts'); this.state=STATE.EXIT; break; }
            this.state = STATE.MENU; // or allow retry? choose menu for now
            break;
        }
        case STATE.FORGOT: {
            var fu = this._getPrompt('Username or Email:', LEN_NETMAIL);
            if(fu!==null && fu.length) this._forgotPassword(fu);
            this.state = STATE.MENU; break;
        }
        case STATE.SIGNUP: this._signUp(); break;
        case STATE.GUEST: this._loginAsGuest(); break;
        case STATE.EXIT: this._exitProgram(); break;
    }
};

FutureLogin.prototype.run = function(){
    // Ensure node shows logon activity
    try { system.node_list[bbs.node_num-1].action = 'Future Login'; } catch(e){}
    this._updateState();
    try { if(!this._headerDrawn){ this._renderHeader(); this._headerDrawn=true; } if(this.headerFrame) this.headerFrame.top(); if(this.headerSepFrame) this.headerSepFrame.top(); if(this.menuFrame) this.menuFrame.top(); if(this.promptFrame) this.promptFrame.top(); } catch(e){}
    while(!this.done){
        this._readMenuInput();
        // Draw animations first so overlay (menu) sits on top when transparent
        // Cycle external timer events (animations)
        try { if(this._timer) this._timer.cycle(); else if(this.animMgr) this.animMgr.tick(); } catch(e){}
    // Ensure menu frame stays on top (after animations possibly create frames)
    // Update last key time opportunistically (peek one key without consuming state machine?) handled in _updateState directly.
        if(this.state===STATE.EXIT && bbs.online && !this.done){ /* user chose exit */ bbs.hangup(); }

    }
    this._closeFrames();
    // Final cleanup pass (idempotent)
    this.cleanupAndExit('run-loop-exit');
    this._releaseModules();
};

// Entry point
try {
    if(!(bbs.sys_status & SS_USERON)){
        var fl = new FutureLogin();
        fl.run();
    } else {
        // Re-login scenario: logout then re-init
        bbs.logout();
        system.node_list[bbs.node_num-1].status = NODE_LOGON;
        var fl2 = new FutureLogin();
        fl2.run();
    }
} catch(ex){
    log(LOG_ERR,'future-login exception: '+ex);
    try{ if(bbs.online) bbs.hangup(); }catch(e){}
    try { if(typeof fl !== 'undefined' && fl && fl.cleanupAndExit) fl.cleanupAndExit('exception'); } catch(e){}
}

})();


