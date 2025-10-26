
// future-login.js
// Minimal state-driven login module skeleton for Synchronet
// Focus: Core logic and state transitions (no advanced UI yet)
// Will be extended with frames/visuals later.
require("userdefs.js", "USER_MOUSE");
load('/sbbs/xtrn/future-login/random-ansi.js'); //require("./future-login/random-ansi.js", "RandomAnsi");
load('sbbsdefs.js');
load('frame.js');

console.clear(WHITE | BG_BLACK, false);
var CanvasAnimations = load('/sbbs/xtrn/future-login/canvas-animations.js');
var AvatarsMod = null;
try {
    AvatarsMod = load('/sbbs/xtrn/future-login/avatars-float.js');
} catch (e) { try { log(LOG_ERR, 'future-login avatars-float load failed: ' + e); } catch (_) { } }

console.autoterm |= USER_MOUSE;
(function () {
    // Polyfill for environments lacking Object.assign (older Synchronet JS engines)
    if (typeof Object.assign !== 'function') {
        Object.assign = function (target) {
            if (target == null) throw new TypeError('Cannot convert undefined or null to object');
            var to = Object(target);
            for (var i = 1; i < arguments.length; i++) {
                var src = arguments[i];
                if (src != null) {
                    for (var key in src) {
                        if (Object.prototype.hasOwnProperty.call(src, key)) to[key] = src[key];
                    }
                }
            }
            return to;
        };
    }
    "use strict";

    // UI style/color constants
    var UI = {
        LIGHTBAR_BG: BG_MAGENTA | WHITE,
        MENU_FG: YELLOW,
        MENU_DIM: LIGHTGRAY,
        HOTKEY_FG: YELLOW,
        PROMPT_LABEL_FG: LIGHTCYAN,
        PROMPT_INPUT_FG: LIGHTMAGENTA,
        STATUS_FG: WHITE,
        HEADER_FG: MAGENTA
    };
    // Header gradient palette (cyclic). Use simple bright colors; can be overridden later.
    var HEADER_GRADIENT = [LIGHTMAGENTA, LIGHTRED, YELLOW, LIGHTGREEN, LIGHTCYAN, LIGHTBLUE, LIGHTCYAN, LIGHTGREEN, YELLOW, LIGHTRED];

    var xtrnPath = '/sbbs/xtrn/future-login/'
    // Configuration: absolute path only (no modopts, no search)
    var opts = {};
    // var __cfg_path = js.exec_dir + 'future-login.ini'; 
    var __cfg_path = xtrnPath + 'future-login.ini';
    try {
        if (!file_exists(__cfg_path)) throw 'missing config ' + __cfg_path;
        var f = new File(__cfg_path);
        if (!f.open('r')) throw 'cannot open ' + __cfg_path;
        var raw = f.readAll().join('\n');
        f.close();
        var current = null; var lines = raw.split(/\r?\n/); var local = {};
        for (var i = 0; i < lines.length; i++) {
            var line = lines[i].replace(/^\s+/, '').replace(/\s+$/, '');
            if (!line.length) continue;
            if (line.charAt(0) === ';' || line.charAt(0) === '#') continue;
            var cpos = line.search(/[;#]/); if (cpos > 0) { line = line.substring(0, cpos).replace(/\s+$/, ''); }
            if (!line) continue;
            var m = line.match(/^\[(.+?)\]$/); if (m) { current = m[1]; if (!local[current]) local[current] = {}; continue; }
            if (!current) continue;
            var kv = line.split(/=/); if (kv.length < 2) continue;
            var k = kv.shift().trim(); var v = kv.join('=').trim();
            if (/^(true|false)$/i.test(v)) v = /^true$/i.test(v);
            else if (/^[0-9]+$/i.test(v)) v = parseInt(v, 10);
            local[current][k] = v;
        }
        if (!local.future_login) throw 'missing [future_login] section';
        var anim = {};
        for (var key in local.future_login) {
            if (key.indexOf('animations.') === 0) {
                var sub = key.substr('animations.'.length); anim[sub] = local.future_login[key]; delete local.future_login[key];
            }
        }
        // Manual copy (avoid relying on native Object.assign across nodes)
        for (var __k in local.future_login) if (Object.prototype.hasOwnProperty.call(local.future_login, __k)) opts[__k] = local.future_login[__k];
        if (Object.keys(anim).length) {
            opts.animations = {};
            for (var __a in anim) if (Object.prototype.hasOwnProperty.call(anim, __a)) opts.animations[__a] = anim[__a];
        }
        if (opts.debug) { try { log(LOG_DEBUG, 'future-login config loaded from ' + __cfg_path); } catch (e) { } }
    } catch (e) {
        log(LOG_ERR, 'future-login config error: ' + e);
        return; // abort script
    }
    if (opts.max_attempts === undefined) opts.max_attempts = 10;
    if (opts.allow_guest === undefined) opts.allow_guest = true;
    if (opts.email_passwords === undefined) opts.email_passwords = true;
    if (opts.confirm_email_address === undefined) opts.confirm_email_address = false;
    if (opts.inactive_hangup === undefined) opts.inactive_hangup = 30;
    if (opts.transparent_menu === undefined) opts.transparent_menu = true; // allow menu to overlay animation
    if (opts.disable_animations === undefined) opts.disable_animations = false; // test aid: set true to skip animations
    if (opts.header_gradient === undefined) opts.header_gradient = true;

    // Adjust inactivity (mirrors logic in stock login)
    try {
        if (opts.inactive_hangup && opts.inactive_hangup < console.max_socket_inactivity && !(console.autoterm & (USER_ANSI | USER_PETSCII | USER_UTF8)))
            console.max_socket_inactivity = opts.inactive_hangup;
    } catch (e) { }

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

    function FutureLogin() {
        this.menuItems = [
            { label: 'Login', state: STATE.USERNAME, hotkey: 'L', hotkeys: ['1', 'l', 'L'] },
            { label: 'New User', state: STATE.SIGNUP, hotkey: 'N', hotkeys: ['2', 'n', 'N'] },
            { label: 'Forgot Password', state: STATE.FORGOT, hotkey: 'F', hotkeys: ['3', 'f', 'F'] },
            { label: 'Guest Login', state: STATE.GUEST, hotkey: 'G', hotkeys: ['4', 'g', 'G'] },
            { label: 'Exit', state: STATE.EXIT, hotkey: 'X', hotkeys: ['5', 'q', 'Q', 'x', 'X', 'e', 'E'] }
        ];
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
        this._lastStatusShown = null; // null sentinel ensures first _updateState() triggers draw if needed
        // Input handling parameters
        this.inputPollMs = (opts.input_poll_ms && opts.input_poll_ms > 0) ? opts.input_poll_ms : 5; // mswait between loop iterations
        // Enhanced menu metadata

        this.menuIndex = 0;
        this._lastMenuIndexDrawn = -1;
        this._mouseEnabled = false;
        this._debugKeys = true;
        this._pendingEsc = null; // no longer used with immediate parsing (kept for safety)
        this._hotspotsRegistered = false;
        // Prompt handling
        this.promptMode = false;      // true when capturing line input
        this.promptLabel = '';        // current prompt label (e.g. 'Username:')
        this.promptBuffer = '';       // user-entered text buffer
        this.promptMax = 40;          // max length for current prompt
        this._pendingPromptResolve = null; // function(resultString|null)
        this._loginErrors = 0;
        this._user = null;
        this._email = null;
        // Force initial menu render so first item is highlighted immediately
        this._forceFullRedraw = true;
        try { this._renderMenu(); } catch (_initDrawErr) { }
        // Header gradient animation state
        this._headerText = system.name;
        this._headerGradOffset = 0;
        this._lastHeaderGradTick = 0;
        this._headerGradFps = 8.1; // target frames per second for header gradient
        // Track last prompt drawn length to allow minimal erase without painting background
        this._lastPromptLength = 0;
    };

    // --- Input Helpers ------------------------------------------------------
    // Read a single key or arrow sequence for the menu. Returns a normalized token:
    // 'UP','DOWN','LEFT','RIGHT','ESC','ENTER','CHAR:<c>' or null
    FutureLogin.prototype._readKeyboardInput = function () {
        try {
            if (this.animMgr == null) return;
            var fastest = this.animMgr.fps > this._headerGradFps ? this.animMgr.fps : this._headerGradFps;
            var faster = fastest - (0.1 * fastest)
            var k = console.inkey(K_NOECHO | K_NOSPIN, faster);
            if (!k) return;
            if (!this.promptMode) {
                // Ensure transient frames remain transparent before any redraw
                if (this.msgFrame) { this.msgFrame.transparent = true; }
                if (this.promptFrame) { this.promptFrame.transparent = true; }
                this.promptFrame.cycle();
                this._applyMenuInput(k);
                this._updateState();
                return;
            }
            // Prompt editing mode
            if (k === '\r') { // ENTER
                this._finishPrompt();
                return;
            }
            if (k === '\x1B') { // ESC aborts prompt
                this._finishPrompt(null);
                return;
            }
            if (k === '\b') {
                if (this.promptBuffer.length) {
                    this.promptBuffer = this.promptBuffer.slice(0, -1);
                    this._updatePrompt(null, true); // backspace flag triggers erase
                }
                return;
            }
            if (k === KEY_LEFT || k === KEY_RIGHT || k === KEY_UP || k === KEY_DOWN) {
                // Ignore nav keys in prompt for now
                return;
            }
            if (typeof k === 'string' && k.length === 1 && this.promptBuffer.length < this.promptMax) {
                this.promptBuffer += k; // append single char
                this._updatePrompt(k, false);
            }
        } catch (err) {
            log('ERR Read menu input ' + err);
        }
    };

    // Apply a menu input token; mutates state/menuIndex as needed
    FutureLogin.prototype._applyMenuInput = function (key) {
        if (!key) return;
        switch (key) {
            case KEY_UP:
                this.menuIndex = (this.menuIndex + this.menuItems.length - 1) % this.menuItems.length;
                this._renderMenu(); return;
            case KEY_DOWN:
                this.menuIndex = (this.menuIndex + 1) % this.menuItems.length;
                this._renderMenu(); return;
            case '\x1B':  // ESCAPE KEY
                this.state = STATE.EXIT; return;
            case '\r':
                var sel = this.menuItems[this.menuIndex]; this.state = sel.state; return;
            default:
                var ch = key;
                // Hotkeys scan
                for (var i = 0; i < this.menuItems.length; i++) {
                    var it = this.menuItems[i];
                    for (var h = 0; h < it.hotkeys.length; h++) {
                        if (ch === it.hotkeys[h]) {
                            var prevIndex = this.menuIndex;
                            this.menuIndex = i;
                            if (prevIndex !== i) this._renderMenu(); // ensure lightbar moves on hotkey
                            this.state = it.state;
                            return;
                        }
                    }
                }
        }
    }

    // Optional explicit module reference nulling (mostly symbolic in this runtime)
    FutureLogin.prototype._releaseModules = function () {
        try { CanvasAnimations = null; } catch (e) { }
        try { AvatarsMod = null; } catch (e) { }
    };

    // Centralized cleanup to free frames, animations, timers, references.
    FutureLogin.prototype.cleanupAndExit = function (cb, showAnsi) {
        console.clear(WHITE | BG_BLACK, false);
        // Stop animation manager & underlying timer events
        try { if (this.animMgr) { try { this.animMgr.dispose(); } catch (e) { } } } catch (e) { }
        // Close frames explicitly (prompt first, then others)
        try { this._closeFrames(); } catch (e) { }
        // Null out heavy references to encourage GC in JS runtime
        try { this.animMgr = null; } catch (e) { }
        try { this.rootFrame = this.canvasFrame = this.menuFrame = this.promptFrame = null; } catch (e) { }
        try { this._timer = null; } catch (e) { }
        console.clear(WHITE | BG_BLACK, true);
        if (showAnsi) {
            RandomAnsi(null, null, function () {
                cb(true);
            });
        } else {
            cb(true);
        }
    };

    FutureLogin.prototype._status = function (msg) { this.lastStatus = msg || ''; };
    // _updatePrompt(charOrNull, isBackspace)
    // Incremental draw: only re-render changed tail instead of clearing entire frame.
    FutureLogin.prototype._updatePrompt = function (ch, isBackspace) {
        if (!this.promptFrame) return;
        var f = this.promptFrame;
        // Reassert transparency every draw in case previous code altered it
        f.transparent = true;
        var rawLabel = this.promptLabel || '';
        var sep = ' : ';
        var labelLen = rawLabel.length + sep.length;
        var maxInputCols = Math.max(0, f.width - labelLen);
        // Build masked/current input representation
        var input = this.promptBuffer;
        if (this.state === STATE.PASSWORD) input = Array(input.length + 1).join('*');
        if (input.length > maxInputCols) input = input.substr(0, maxInputCols);
        try {
            // Draw label & separator (static portion)
            f.gotoxy(1, 1); f.attr = UI.PROMPT_LABEL_FG; f.putmsg(rawLabel);
            f.attr = YELLOW; f.putmsg(sep);
            // Draw (or update) input portion only
            f.attr = UI.PROMPT_INPUT_FG; f.putmsg(input);
            // If previous draw was longer than current (e.g., backspace), erase leftover chars by printing spaces using transparent attr
            var currentLen = labelLen + input.length;
            if (this._lastPromptLength > currentLen) {
                var diff = this._lastPromptLength - currentLen;
                // Move to first leftover column and overwrite with spaces; since frame is transparent, background shows through
                f.gotoxy(1 + currentLen, 1);
                f.putmsg(Array(diff + 1).join(' '));
            }
            this._lastPromptLength = currentLen;
            f.cycle();
            var cursorCol = labelLen + this.promptBuffer.length;
            if (cursorCol > f.width) cursorCol = f.width;
            console.gotoxy(f.x + cursorCol, f.y);
        } catch (e) { }
    };

    FutureLogin.prototype._beginPrompt = function (label, max, cb) {
        this.promptFrame.clear();
        this.promptMode = true;
        this.promptLabel = label || '';
        this.promptBuffer = '';
        this.promptMax = max || 40;
        this._pendingPromptResolve = cb;
        this._lastPromptLength = 0; // reset length tracker for fresh prompt
        this._updatePrompt();
    };

    FutureLogin.prototype._finishPrompt = function (result) {
        switch (this.state) {
            case STATE.USERNAME:
                var userNum = this._userExists(this.promptBuffer);
                if (userNum > 0) {
                    var u = new User(userNum);
                    this._user = u;
                    this.promptBuffer = '';
                    this.state = STATE.PASSWORD;
                    this.loginErrors = 0;
                    this._beginPrompt("Password:");
                    this.msgFrame.putmsg(this._user.alias + " located.", LIGHTGREEN);
                } else {
                    this.msgFrame.putmsg(this.promptBuffer + " not found.", LIGHTRED);
                    this.promptFrame.clear();
                    this.msgFrame.cycle();
                    this.state = STATE.MENU;
                    this.promptMode = false;
                    this._updateState();
                    this._loginErrors++;
                }
                this.msgFrame.top();
                break;
            case STATE.PASSWORD:
                var pass = this.promptBuffer.toUpperCase();
                if (pass === this._user.security.password) {
                    var self = this;
                    this.msgFrame.putmsg("SUCCESS", LIGHTGREEN);
                    bbs.login(self._user.name, pass, pass);
                    this.cleanupAndExit(function (done) {
                        self.state = STATE.DONE;
                        self.done = true;
                        bbs.logon();
                        exit();
                        return;
                    }, false);
                } else {
                    this.promptBuffer = '';
                    this.msgFrame.clear();
                    this.msgFrame.putmsg("Password Incorrect!", LIGHTRED);
                    this._loginErrors++;
                    if (this._loginErrors > 3) {
                        this.msgFrame.clear();
                        this.msgFrame.putmsg("Too many failed login attempts.", LIGHTRED);
                        this.promptFrame.clear();
                        this.msgFrame.cycle();
                        this.state = STATE.MENU;
                        this.promptMode = false;
                        this._updateState();
                    } else {
                        this.promptLabel = 'Try again';
                        this._updatePrompt();
                    }
                }
                break;
            case STATE.FORGOT:
                var email = this.promptBuffer;
                if (!this._email && !!email) {
                    this._email = email;
                    this._beginPrompt("Confirm email:");
                    return;
                }
                if (this._email && email.toLowerCase() === this._email.toLowerCase()) {
                    // we've already checked their email once and it matches
                    this._emailAcctInfo(email);
                    this.state = STATE.MENU;
                    this.msgFrame.putmsg("Sent email to " + email, CYAN);
                    this.promptLabel = '';
                    this.promptBuffer = '';
                    this._email = null;
                    this.promptMode = false;
                    this._updatePrompt();
                    this._updateState();
                }
                if (this._email && email.toLowerCase() !== this._email.toLowerCase()) {
                    this._loginErrors++;
                    this.msgFrame.putmsg("Email does not match " + this._email, RED);
                    this.promptLabel = '';
                    this.promptBuffer = '';
                    this.promptMode = false;
                    this._updatePrompt();
                    this._email = null;
                    this.state = STATE.MENU;
                    this._updateState();
                }
                break;
            default:
                // log(this.state + ' prompt finished with result='+JSON.stringify(this.promptBuffer));
                break;
        }
        this._bringFgFramesToTop();
    };

    FutureLogin.prototype._initFrames = function () {
        try {
            var maxW = 80, maxH = 25;
            var termW = console.screen_columns, termH = console.screen_rows;
            var rw = Math.min(termW, maxW);
            var rh = Math.min(termH, maxH);
            try {
                this.rootFrame = new Frame(1, 1, rw, rh, BG_BLACK | LIGHTGRAY);
                this.rootFrame.open();
                if (!this.rootFrame.width || !this.rootFrame.height) throw 'bad dims';
            } catch (inner) {
                this.rootFrame = new Frame(1, 1, termW, termH, BG_BLACK | LIGHTGRAY);
                this.rootFrame.open();
            }
            this.canvasFrame = new Frame(1, 1, this.rootFrame.width, this.rootFrame.height, BG_BLACK | LIGHTGRAY, this.rootFrame);
            this.canvasFrame.open();
            var mw = opts.menu_width && opts.menu_width > 10 ? Math.min(this.rootFrame.width - 4, opts.menu_width) : Math.min(this.rootFrame.width - 4, 70);
            this.headerFrame = new Frame(2, 2, mw, 1, UI.HEADER_FG, this.canvasFrame);
            if (opts.transparent_menu) try { this.headerFrame.transparent = true; } catch (_h) { }
            this.headerFrame.open();
            // Only create separator/spacer when NOT transparent
            if (!opts.transparent_menu) {
                this.headerSepFrame = new Frame(2, 3, mw, 1, UI.HEADER_FG, this.canvasFrame);
                this.headerSepFrame.open();
            } else {
                this.headerSepFrame = null; // no spacer -> menu hugs header
            }
            var mh = 5; // menu height
            var menuY = 4; // collapse blank row when transparent
            var menuAttr = opts.transparent_menu ? UI.MENU_FG : (BG_BLUE | UI.MENU_FG);
            this.menuFrame = new Frame(2, menuY, mw, mh, menuAttr, this.canvasFrame);
            if (opts.transparent_menu) try { this.menuFrame.transparent = true; } catch (tf) { }
            this.menuFrame.open();
            // Prompt line directly below menu. Always transparent so animation shows behind input.
            this.promptFrame = new Frame(2, menuY + mh + 1, mw, 1, UI.MENU_FG, this.canvasFrame);
            try { this.promptFrame.transparent = true; } catch (_pf) { }
            this.promptFrame.open();
            this.msgFrame = new Frame(2, this.promptFrame.y - 1, mw, 1, UI.MENU_FG, this.canvasFrame);
            this.msgFrame.transparent = true; // ensure status/messages overlay animations
            this.msgFrame.open();
        } catch (e) {
            try { log(LOG_WARNING, 'future-login frames disabled: ' + e); } catch (ee) { }
            this.rootFrame = this.canvasFrame = this.menuFrame = this.promptFrame = this.headerFrame = this.headerSepFrame = null;
        }
        this._renderMenu();
    };

    FutureLogin.prototype._renderHeader = function () {
        if (!this.headerFrame) return;
        try { this.headerFrame.clear(); } catch (e) { }
        var t = this._headerText || 'Future Login Menu';
        if (t.length > this.headerFrame.width) t = t.substr(0, this.headerFrame.width);
        this.headerFrame.gotoxy(1, 1); this.headerFrame.attr = UI.HEADER_FG; this.headerFrame.putmsg('\x01n\x01h' + t); this.headerFrame.cycle();
        if (this.headerSepFrame) {
            try { this.headerSepFrame.clear(); } catch (e) { }
            // draw a subtle separator line (can be blank if animations desired behind)
            var sep = '';
            if (!opts.transparent_menu) { sep = Array(this.headerSepFrame.width + 1).join('-'); }
            else { sep = Array(this.headerSepFrame.width + 1).join(' '); }
            this.headerSepFrame.gotoxy(1, 1); this.headerSepFrame.attr = LIGHTGRAY; this.headerSepFrame.putmsg(sep); this.headerSepFrame.cycle();
        }
    };

    // Animate header gradient (lightweight). Each tick shifts palette offset and redraws with per-char color.
    FutureLogin.prototype._animateHeaderGradient = function () {
        // if(!opts.header_gradient) return;
        // // Throttle by fps
        // var now = system.timer;
        // var minDelta = 1/this._headerGradFps;
        // if((now - this._lastHeaderGradTick) < minDelta) return;
        // this._lastHeaderGradTick = now;
        if (!this.headerFrame) return;
        var text = this._headerText;
        if (!text) return;
        if (text.length > this.headerFrame.width) text = text.substr(0, this.headerFrame.width);
        var off = this._headerGradOffset++;
        var plen = HEADER_GRADIENT.length;
        try {
            this.headerFrame.gotoxy(1, 1);
            for (var i = 0; i < text.length; i++) {
                var color = HEADER_GRADIENT[(off + i) % plen];
                this.headerFrame.attr = color;
                this.headerFrame.putmsg(text.charAt(i));
            }
            this.headerFrame.cycle();
        } catch (e) { }
    };

    FutureLogin.prototype._initAnimations = function () {
        if (!this.canvasFrame) return;
        if (opts.disable_animations || (opts.animations && opts.animations.disabled === true)) { this.animMgr = null; return; }
        try {
            var cfg = opts.animations || {};
            // Normalize sequence (comma/space separated string -> array)
            var seq = cfg.sequence || [];
            if (typeof seq === 'string') seq = seq.split(/[ ,;]+/).filter(Boolean);
            var manager = new CanvasAnimations.AnimationManager(this.canvasFrame, {
                switch_interval: cfg.switch_interval || 45,
                sequence: seq,
                clear_on_switch: cfg.clear_on_switch,
                debug: cfg.debug,
                fps: cfg.fps || (cfg.min_ms_per_tick ? Math.max(1, Math.floor(1000 / cfg.min_ms_per_tick)) : undefined),
                random: cfg.random === true || cfg.random === 1 || /^(true|yes|on)$/i.test(String(cfg.random || ''))
            });
            manager.add('tvstatic', CanvasAnimations.TvStatic);
            manager.add('matrix', CanvasAnimations.MatrixRain);
            manager.add('life', CanvasAnimations.Life);
            if (AvatarsMod && AvatarsMod.AvatarsFloat) manager.add('avatars', AvatarsMod.AvatarsFloat);
            if (manager.opts.random) {
                // Immediately start a random animation
                manager.start();
            } else if (cfg.start) {
                manager.start(cfg.start);
                if (seq && seq.length) {
                    var idx = seq.indexOf(cfg.start);
                    if (idx >= 0) manager._seqIndex = idx + 1;
                }
            } else if (seq && seq.length) {
                manager.start(seq[0]);
                manager._seqIndex = 1;
            }
            this.animMgr = manager;
            // External timer (mandatory) drives animation frames & switching
            try { if (typeof Timer === 'undefined') load('event-timer.js'); } catch (_et) { }
            if (typeof Timer === 'function') {
                try {
                    this._timer = new Timer();
                    var self = this;
                    var frameMs = Math.max(1, Math.floor(1000 / manager.fps));
                    this._animFrameEvent = this._timer.addEvent(frameMs, true, function () {
                        if (self.animMgr) self.animMgr.tick();
                    }, [], this);
                    if (manager.interval > 0) {
                        this._animSwitchEvent = this._timer.addEvent(manager.interval * 1000, true, function () {
                            if (self.animMgr) self.animMgr.start();
                            this._bringFgFramesToTop();
                        }, [], this);
                    }
                    this._animateHeaderEvent = this._timer.addEvent(1000 / this._headerGradFps, true, function () {
                        self._animateHeaderGradient();
                    }, [], this);
                } catch (timerErr) { try { log(LOG_ERR, 'future-login external timer setup failed: ' + timerErr); } catch (_te) { } }
            }
        } catch (e) { this.animMgr = null; }
    };

    FutureLogin.prototype._renderMenu = function () {
        var selChanged = this._lastMenuIndexDrawn !== this.menuIndex;
        // ---
        if (this.promptFrame) this.promptFrame.transparent = true;
        var f = this.menuFrame;
        if (!this._hotspotsRegistered) {
            try { f.clear(); } catch (e) { }
            console.mouse_mode = true;
            for (var li = 0; li < this.menuItems.length; li++) {
                this._drawMenuLine(li, li === this.menuIndex, true);
            }
            this._hotspotsRegistered = true;
        } else if (selChanged) {
            // Redraw only previous and new selection lines
            this._drawMenuLine(this._lastMenuIndexDrawn, false, false);
            this._drawMenuLine(this.menuIndex, true, false);
        }
        f.cycle();
        this._lastMenuIndexDrawn = this.menuIndex; this._lastStatusShown = this.lastStatus; this._forceFullRedraw = false;
    };

    FutureLogin.prototype._lineTextForIndex = function (i) {
        var it = this.menuItems[i];
        var label = it.label;
        var hk = it.hotkey;
        if (hk) {
            var idx = label.toLowerCase().indexOf(hk.toLowerCase());
            if (idx >= 0) {
                // Insert attribute codes around hotkey (simplistic)
                label = label.substring(0, idx) + '\x01n\x01h' + label.charAt(idx) + '\x01n' + label.substring(idx + 1);
            }
        }
        var line = ' ' + (i + 1) + ') ' + label + ' ';
        if (line.length > this.menuFrame.width) line = line.substr(0, this.menuFrame.width);
        return line;
    };

    FutureLogin.prototype._drawMenuLine = function (i, selected, registerHotspot) {
        if (!this.menuFrame || i < 0 || i >= this.menuItems.length) return;
        var f = this.menuFrame;
        var line = this._lineTextForIndex(i);
        var padded = line;
        if (!opts.transparent_menu && padded.length < f.width) padded += Array(f.width - padded.length + 1).join(' ');
        // Draw using frame-relative coordinates (1-based inside frame)
        f.gotoxy(1, 1 + i);
        f.attr = opts.transparent_menu ? UI.MENU_FG : UI.MENU_DIM;
        f.putmsg(padded);
        if (selected) {
            f.gotoxy(1, 1 + i);
            f.attr = UI.LIGHTBAR_BG;
            var hl = line + (line.length < f.width && !opts.transparent_menu ? Array(f.width - line.length + 1).join(' ') : '');
            f.putmsg(hl);
        }
        if (registerHotspot) {
            // First attempt: simplest signature used widely in stock scripts (just the key)
            if (typeof console.add_hotspot === 'function') {
                var hotkey = this.menuItems[i].hotkey;
                // Absolute coordinates for hotspot (console.add_hotspot expects absolute screen positions for coordinate form)
                var absX = f.x; // frame's absolute left
                var absY = f.y + i; // row of this menu item
                var effectiveLen;
                if (opts.transparent_menu) {
                    // Only visible characters in the (possibly truncated) line
                    effectiveLen = line.length;
                } else {
                    // Light-bar highlight fills entire frame width in opaque mode
                    effectiveLen = f.width;
                }
                // stop_x is inclusive; subtract 1 to cover exactly effectiveLen columns
                var p = { hotkey: hotkey, hungry: true, x: absX, y: absY - 1, stop_x: absX + effectiveLen - 1 };
                try {
                    console.add_hotspot(p.hotkey, p.hungry, p.x, p.stop_x, p.y);
                } catch (err) {
                    console.log('ERRROR ADDING HOTSPOT', JSON.stringify(err));
                }
            }
        }
    };

    FutureLogin.prototype._drawStatusLine = function () {
        if (!this.menuFrame) return;
        var f = this.menuFrame;
        // Clear existing status area
        var y = 1 + this.menuItems.length;
        f.gotoxy(1, y);
        var blank = Array(f.width + 1).join(' ');
        f.attr = opts.transparent_menu ? WHITE : LIGHTGRAY;
        f.putmsg(blank);
        if (this.lastStatus) {
            var status = '[' + this.lastStatus + ']'; if (status.length > f.width) status = status.substr(0, f.width);
            f.gotoxy(1, y);
            var pad = status; if (pad.length < f.width) pad += Array(f.width - pad.length + 1).join(' ');
            f.putmsg(pad);
        }
    };

    FutureLogin.prototype._bringFgFramesToTop = function () {
        if (this.msgFrame) this.msgFrame.top();
        if (this.promptFrame) this.promptFrame.top();
        if (this.menuFrame) this.menuFrame.top();
        if (this.headerSepFrame) this.headerSepFrame.top();
        if (this.headerFrame) this.headerFrame.top();
    }
    FutureLogin.prototype._closeFrames = function () {
        function safeClose(fr) { try { if (fr) fr.clear(); fr.close(); } catch (e) { } }
        safeClose(this.promptFrame);
        safeClose(this.menuFrame);
        safeClose(this.headerFrame);
        safeClose(this.headerSepFrame);
        safeClose(this.canvasFrame);
        safeClose(this.rootFrame);
        this.promptFrame = this.menuFrame = this.headerFrame = this.headerSepFrame = this.canvasFrame = this.rootFrame = null;
    };

    FutureLogin.prototype._userExists = function (name) {
        if (!name) return 0;
        return system.matchuser(name) || 0;
    };

    FutureLogin.prototype._passwordIsGood = function (name) {
        // Use bbs.login imitation without side-effects: we call bbs.login and if success, user is loaded
        try {
            if (!name) return false;
            if (bbs.login(name, PASSWORD_PROMPT)) return true;
        } catch (e) { this._status('Login error'); }
        return false;
    };

    FutureLogin.prototype._forgotPassword = function (name) {
        if (!opts.email_passwords) { this._status('Recovery disabled'); return; }
        if (!name) { this._status('No input'); return; }
        if (this._emailAcctInfo(name)) return; // _emailAcctInfo sets status itself
    };

    FutureLogin.prototype._emailAcctInfo = function (identifier) {
        identifier = (identifier || '').trim();
        if (!identifier.length) { this._status('Nothing entered'); return false; }
        var unum = 0;
        try {
            if (identifier.indexOf('@') > -1)
                unum = system.matchuserdata(U_NETMAIL, identifier, 1); // skip sysop
            else
                unum = system.matchuser(identifier);
        } catch (e) { unum = 0; }
        if (!unum) { this._status('Unknown user'); return false; }
        var u = new User(unum);
        if ((u.settings & (USER_DELETED | USER_INACTIVE))) { this._status('Inactive user'); return false; }
        if (u.is_sysop) { this._status('Sysop excluded'); return false; }
        if (!u.netmail || netaddr_type(u.netmail) !== NET_INTERNET) { this._status('No email on file'); return false; }
        var email_addr = u.netmail;
        var mb = new MsgBase('mail');
        if (!mb.open()) { this._status('Mail base error'); return false; }
        var body = 'Account information requested on ' + system.timestr() + "\r\n";
        body += 'From ' + client.host_name + ' [' + client.ip_address + '] via ' + client.protocol + ' (TCP ' + client.port + ')\r\n\r\n';
        body += 'Alias: ' + u.alias + ' (#' + u.number + ')\r\n';
        body += 'Created: ' + system.timestr(u.stats.firston_date) + '\r\n';
        body += 'Last on: ' + system.timestr(u.stats.laston_date) + '\r\n';
        body += 'Password: ' + u.security.password + '\r\n';
        var ok = mb.save_msg({ to: u.alias, to_net_addr: email_addr, to_net_type: NET_INTERNET, from: system.operator, from_ext: '1', subject: system.name + ' account info' }, body);
        mb.close();
        this._status(ok ? 'Password emailed' : 'Email failed');
        return ok;
    };

    FutureLogin.prototype._signUp = function () {
        // Cleanup before yielding control to stock routines
        if (true) {
            this.state = STATE.DONE;
            this.done = true;
            this.cleanupAndExit(function (done) {
                load(system.mods_dir + "future_signup/future_signup.js");

                // if (bbs.newuser()) {
                //     bbs.logon()

                // }
                return;
            }, false);
        } else {
            this._status('Signup aborted');
            this.state = STATE.MENU;
        }
    };

    FutureLogin.prototype._loginAsGuest = function () {
        // Cleanup before yielding control to stock routines
        if (!opts.allow_guest) { this._status('Guest disabled'); this.state = STATE.MENU; return; }
        var g = system.matchuser('guest');
        if (!g) { this._status('Guest missing'); this.state = STATE.MENU; return; }
        // Try automatic guest login (no password) first
        this.cleanupAndExit(function (done) {
            if (bbs.login('guest', PASSWORD_PROMPT)) {
                bbs.logon();
                this.state = STATE.DONE;
                this.done = true;
                exit();
            }
            this.username = 'guest';
            this._status('Enter guest password');
            this.state = STATE.PASSWORD;
            return;
        });

    };

    FutureLogin.prototype._exitProgram = function () {
        this.cleanupAndExit(function (done) {
            this.state = STATE.DONE;
            this.done = true;
        }, true)
    };

    FutureLogin.prototype._updateState = function () {
        switch (this.state) {
            case STATE.SIGNUP: this._signUp(); break;
            case STATE.GUEST: this._loginAsGuest(); break;
            case STATE.EXIT: this._exitProgram(); break;
            case STATE.USERNAME:
                this._beginPrompt("Username"); break;
            case STATE.FORGOT:
                this._beginPrompt("Email for account recovery"); break;
            default:
                break;
        }
    };

    FutureLogin.prototype.run = function () {
        // Ensure node shows logon activity
        try { system.node_list[bbs.node_num - 1].action = 'Future Login'; } catch (e) { }
        this._updateState();
        try { if (!this._headerDrawn) { this._renderHeader(); this._headerDrawn = true; } if (this.headerFrame) this.headerFrame.top(); if (this.headerSepFrame) this.headerSepFrame.top(); if (this.menuFrame) this.menuFrame.top(); if (this.promptFrame) this.promptFrame.top(); } catch (e) { }
        while (!this.done) {
            this._readKeyboardInput();
            // Draw animations first so overlay (menu) sits on top when transparent
            // Cycle external timer events (animations)
            try { if (this._timer) this._timer.cycle(); else if (this.animMgr) this.animMgr.tick(); } catch (e) { }
            // Header gradient tick (low cost)
            this._animateHeaderGradient();
            // Ensure menu frame stays on top (after animations possibly create frames)
            // Update last key time opportunistically (peek one key without consuming state machine?) handled in _updateState directly.
            if (this.state === STATE.EXIT && bbs.online && !this.done) { /* user chose exit */ bbs.hangup(); }

        }
        // Final cleanup pass (idempotent)
        this.cleanupAndExit(function (done) {
        });
    };

    // Entry point
    try {
        RandomAnsi(function startLoginModule() {
            if (!(bbs.sys_status & SS_USERON)) {
                var fl = new FutureLogin();
                fl.run();
            } else {
                // Re-login scenario: logout then re-init
                bbs.logout();
                system.node_list[bbs.node_num - 1].status = NODE_LOGON;
                var fl2 = new FutureLogin();
                fl2.run();
            }
        });
    } catch (ex) {
        try { if (bbs.online) bbs.hangup(); } catch (e) { }
        try { if (typeof fl !== 'undefined' && fl && fl.cleanupAndExit) fl.cleanupAndExit(function () { return }); } catch (e) { }
    }

})();


