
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
var Scene3dMod = null;
try {
    Scene3dMod = load('/sbbs/mods/load/scene3d.js');
} catch (e) { try { log(LOG_ERR, 'future-login scene3d load failed: ' + e); } catch (_) { } }
// 3dBBS detection, before any art is drawn: the pre-filter answers instantly
// on every ordinary terminal, and only the 3DS client is even asked.
var Scene3dVersion = null;
try { if (Scene3dMod) Scene3dVersion = Scene3dMod.probe(500); } catch (e) { }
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
        HEADER_FG: MAGENTA,
        FORM_BG: BG_BLACK | LIGHTGRAY,
        FORM_BORDER: BG_BLACK | LIGHTRED,
        MENU_LINE: BG_BLACK | LIGHTGRAY,
        MENU_HOTKEY: BG_BLACK | YELLOW,
        MENU_SELECTED_HOTKEY: BG_MAGENTA | YELLOW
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
        var scene3dCfg = {};
        for (var key in local.future_login) {
            if (key.indexOf('animations.') === 0) {
                var sub = key.substr('animations.'.length); anim[sub] = local.future_login[key]; delete local.future_login[key];
            } else if (key.indexOf('scene3d.') === 0) {
                var s3 = key.substr('scene3d.'.length); scene3dCfg[s3] = local.future_login[key]; delete local.future_login[key];
            }
        }
        // Manual copy (avoid relying on native Object.assign across nodes)
        for (var __k in local.future_login) if (Object.prototype.hasOwnProperty.call(local.future_login, __k)) opts[__k] = local.future_login[__k];
        if (Object.keys(anim).length) {
            opts.animations = {};
            for (var __a in anim) if (Object.prototype.hasOwnProperty.call(anim, __a)) opts.animations[__a] = anim[__a];
        }
        if (Object.keys(scene3dCfg).length) {
            opts.scene3d = {};
            for (var __s in scene3dCfg) if (Object.prototype.hasOwnProperty.call(scene3dCfg, __s)) opts.scene3d[__s] = scene3dCfg[__s];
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
    // Output budget. Every number below was measured with tools/linkprobe.py; see tools/README.md.
    if (!/^(scroll|shine|static)$/.test(String(opts.header_mode || ''))) opts.header_mode = 'scroll';
    if (!(opts.header_fps > 0)) opts.header_fps = 8;
    if (opts.link_probe === undefined) opts.link_probe = true;      // measure terminal round trip and adapt
    if (!(opts.link_probe_interval > 0)) opts.link_probe_interval = 10; // seconds between probes while idle
    if (!(opts.lag_lite_ms > 0)) opts.lag_lite_ms = 250;            // round trip at/above this: lite tier
    if (!(opts.lag_slow_ms > 0)) opts.lag_slow_ms = 800;            // round trip at/above this: static tier
    if (!/^(full|lite|static)$/.test(String(opts.link_tier || ''))) opts.link_tier = 'auto';
    if (!(opts.link_full_kbps > 0)) opts.link_full_kbps = 20;          // first-probe bandwidth estimate at/above this: full
    if (!(opts.link_lite_kbps > 0)) opts.link_lite_kbps = 2.5;         // at/above this: lite (56k and 33.6k land here); below: static
    if (!opts.animations) opts.animations = {};
    if (opts.animations.idle_only === undefined) opts.animations.idle_only = true;
    if (!(opts.animations.idle_grace_ms > 0)) opts.animations.idle_grace_ms = 600;
    if (!(opts.animations.lite_fps > 0)) opts.animations.lite_fps = 2;
    if (!opts.animations.lite_sequence) opts.animations.lite_sequence = 'starfield,fireflies';
    if (!/^(scroll|shine|static)$/.test(String(opts.animations.lite_header || ''))) opts.animations.lite_header = 'shine';
    if (!(opts.animations.lite_header_fps > 0)) opts.animations.lite_header_fps = 4;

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

    function getAbsoluteFramePosition(frame) {
        return { x: frame.x, y: frame.y };
    }

    function addMenuItem(items, label, state, hotkey, extraHotkeys) {
        var item = {
            label: label,
            state: state,
            hotkey: hotkey,
            hotkeys: [String(items.length + 1)]
        };
        var addHotkey = function (value) {
            if (!value) return;
            if (item.hotkeys.indexOf(value) < 0) item.hotkeys.push(value);
        };
        var i;

        addHotkey(String(hotkey || '').toLowerCase());
        addHotkey(String(hotkey || '').toUpperCase());

        extraHotkeys = extraHotkeys || [];
        for (i = 0; i < extraHotkeys.length; i++) addHotkey(extraHotkeys[i]);

        items.push(item);
    }

    function buildMenuItems() {
        var items = [];

        addMenuItem(items, 'Login', STATE.USERNAME, 'L');
        addMenuItem(items, 'New User', STATE.SIGNUP, 'N');
        addMenuItem(items, 'Forgot Password', STATE.FORGOT, 'F');
        if (opts.allow_guest) addMenuItem(items, 'Guest Login', STATE.GUEST, 'G');
        addMenuItem(items, 'Exit', STATE.EXIT, 'X', ['q', 'Q', 'x', 'X', 'e', 'E']);

        return items;
    }

    function normalizeAnimationName(name) {
        return String(name || '').toLowerCase().replace(/[\s_-]+/g, '');
    }

    function parseAnimationNameList(value) {
        if (Array.isArray(value)) return value.filter(Boolean);
        if (typeof value !== 'string') return [];
        return value.split(/[ ,;]+/).filter(Boolean);
    }

    function buildAnimationDisableMap(value) {
        var out = {};
        var list = parseAnimationNameList(value);
        var i;
        var key;

        for (i = 0; i < list.length; i++) {
            key = normalizeAnimationName(list[i]);
            if (key) out[key] = true;
        }
        return out;
    }

    function isAnimationDisabled(disabledMap, name, aliases) {
        var i;
        if (!disabledMap) return false;
        if (disabledMap[normalizeAnimationName(name)]) return true;
        aliases = aliases || [];
        for (i = 0; i < aliases.length; i++) {
            if (disabledMap[normalizeAnimationName(aliases[i])]) return true;
        }
        return false;
    }

    function registerAnimation(manager, name, ctor, aliases, disabledMap) {
        var i;
        var alias;

        if (!manager || !name || typeof ctor !== 'function') return;
        if (isAnimationDisabled(disabledMap, name, aliases)) return;
        manager.add(name, ctor);
        aliases = aliases || [];
        for (i = 0; i < aliases.length; i++) {
            alias = aliases[i];
            if (!alias || alias === name) continue;
            manager.animations[alias] = ctor;
        }
    }

    function FutureLogin() {
        this.menuItems = buildMenuItems();
        this.state = STATE.MENU;
        this.username = '';
        this.attempts = 0;
        this.done = false;
        this.lastStatus = '';
        this.debug = opts.debug === true; // enable with future_login: debug=true
        // Frame references
        this.rootFrame = null;      // full-screen manager
        this.canvasFrame = null;    // optional full overlay (future animations)
        this.formHostFrame = null;  // opaque bordered host for all interactive UI
        this.menuFrame = null;      // menu / output
        this.promptFrame = null;    // prompt & user input echo
        this.headerFrame = null;    // header/title frame
        this.headerSepFrame = null; // separator line below header
        this.depth = null;          // 3dBBS text depth layers (null off 3dBBS)
        this._initDepth();          // installed BEFORE the frames so every cell is tagged
        this._initFrames();
        this.animMgr = null;
        this._initAnimations();
        this._lastMenuDraw = 0;
        this._lastStatusShown = null; // null sentinel ensures first _updateState() triggers draw if needed
        // Input handling parameters
        // How long each loop iteration waits for a key. inkey() returns the moment a key arrives,
        // so this bounds the loop rate without adding key latency. 50 ms = 20 iterations/s.
        this.inputPollMs = (opts.input_poll_ms && opts.input_poll_ms > 0) ? opts.input_poll_ms : 50;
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
        // Track last prompt drawn length to allow minimal erase without painting background
        this._lastPromptLength = 0;
        // Link tier state (see "Link tiers" below)
        this._lastKeyAt = Date.now();
        this.tier = null;
        this._tierForced = opts.link_tier !== 'auto' ? opts.link_tier : null;
        this._headerMode = 'static';
        this._headerShinePos = 0;
        this._probe = { lags: [], timeouts: 0, goodStreak: 0, disabled: false, ceiling: 'full', ceilingUntil: 0 };
        this._initTimer();
        this._applyTier(this._tierForced || 'full', this._tierForced ? 'forced by config' : 'start');
    };

    // --- Input Helpers ------------------------------------------------------
    // Read a single key or arrow sequence for the menu. Returns a normalized token:
    // 'UP','DOWN','LEFT','RIGHT','ESC','ENTER','CHAR:<c>' or null
    FutureLogin.prototype._readKeyboardInput = function () {
        try {
            var k = console.inkey(K_NOECHO | K_NOSPIN, this.inputPollMs);
            if (!k) return;
            this._lastKeyAt = Date.now();
            if (!this.promptMode) {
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
        // Un-patch frame.js and flatten the depth table before handing the
        // terminal to the shell, the signup module or a raw ANSI screen.
        try { this._disposeDepth(); } catch (e) { }
        // Null out heavy references to encourage GC in JS runtime
        try { this.animMgr = null; } catch (e) { }
        try { this.rootFrame = this.canvasFrame = this.formHostFrame = this.menuFrame = this.promptFrame = this.msgFrame = null; } catch (e) { }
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

    FutureLogin.prototype._status = function (msg) {
        this.lastStatus = msg || '';
        this._drawStatusLine();
    };
    FutureLogin.prototype._showMessage = function (msg, attr) {
        if (!this.msgFrame) return;
        try {
            this.msgFrame.clear();
            this.msgFrame.gotoxy(1, 1);
            this.msgFrame.attr = attr || UI.STATUS_FG;
            this.msgFrame.putmsg(String(msg || '').substr(0, this.msgFrame.width));
            this.msgFrame.cycle();
        } catch (e) { }
    };

    FutureLogin.prototype._drawFormHostBorder = function () {
        if (!this.formHostFrame) return;
        var f = this.formHostFrame;
        var x;
        var y;
        var tl = ascii(201);
        var tr = ascii(187);
        var bl = ascii(200);
        var br = ascii(188);
        var hz = ascii(205);
        var vt = ascii(186);

        try {
            f.attr = UI.FORM_BG;
            f.clear();
            f.attr = UI.FORM_BORDER;

            for (x = 2; x < f.width; x++) {
                f.gotoxy(x, 1);
                f.putmsg(hz);
                f.gotoxy(x, f.height);
                f.putmsg(hz);
            }
            for (y = 2; y < f.height; y++) {
                f.gotoxy(1, y);
                f.putmsg(vt);
                f.gotoxy(f.width, y);
                f.putmsg(vt);
            }

            f.gotoxy(1, 1); f.putmsg(tl);
            f.gotoxy(f.width, 1); f.putmsg(tr);
            f.gotoxy(1, f.height); f.putmsg(bl);
            f.gotoxy(f.width, f.height); f.putmsg(br);
            f.cycle();
        } catch (e) { }
    };

    // _updatePrompt(charOrNull, isBackspace)
    // Incremental draw: only re-render changed tail instead of clearing entire frame.
    FutureLogin.prototype._updatePrompt = function (ch, isBackspace) {
        if (!this.promptFrame) return;
        var f = this.promptFrame;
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
            var abs = getAbsoluteFramePosition(f);
            var cursorCol = labelLen + this.promptBuffer.length;
            if (cursorCol > f.width) cursorCol = f.width;
            console.gotoxy(abs.x + cursorCol, abs.y);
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
        if (result === null) {
            // Escape: abandon the prompt and return to the menu (previously fell through and
            // submitted the empty buffer, which at the password prompt counted as a failed try).
            this.promptBuffer = '';
            this.promptLabel = '';
            this._email = null;
            this._user = null;
            this.promptMode = false;
            try { this.promptFrame.clear(); this.promptFrame.cycle(); } catch (e) { }
            this.state = STATE.MENU;
            this._showMessage('', UI.STATUS_FG);
            this._updateState();
            this._bringFgFramesToTop();
            return;
        }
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
                    this._showMessage(this._user.alias + " located.", LIGHTGREEN);
                } else {
                    this._showMessage(this.promptBuffer + " not found.", LIGHTRED);
                    this.promptFrame.clear();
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
                    // bbs.login() matches on alias; the stored real name only works
                    // when LOGIN_REALNAME is enabled in main.ini (it is not here)
                    if (!bbs.login(self._user.alias, pass, pass)) {
                        this._showMessage("Login failed - contact sysop", LIGHTRED);
                        this.promptBuffer = '';
                        this.promptFrame.clear();
                        this.state = STATE.MENU;
                        this.promptMode = false;
                        this._updateState();
                        break;
                    }
                    this._showMessage("SUCCESS", LIGHTGREEN);
                    this.cleanupAndExit(function (done) {
                        self.state = STATE.DONE;
                        self.done = true;
                        bbs.logon();
                        exit();
                        return;
                    }, false);
                } else {
                    this.promptBuffer = '';
                    this._showMessage("Password Incorrect!", LIGHTRED);
                    this._loginErrors++;
                    if (this._loginErrors > 3) {
                        this._showMessage("Too many failed login attempts.", LIGHTRED);
                        this.promptFrame.clear();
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
                    this._showMessage("Sent email to " + email, CYAN);
                    this.promptLabel = '';
                    this.promptBuffer = '';
                    this._email = null;
                    this.promptMode = false;
                    this._updatePrompt();
                    this._updateState();
                }
                if (this._email && email.toLowerCase() !== this._email.toLowerCase()) {
                    this._loginErrors++;
                    this._showMessage("Email does not match " + this._email, RED);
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

    // --- 3dBBS depth ---------------------------------------------------------
    // The login screen already has a z-order; it is just never stated. Frames
    // are stacked canvas -> form host -> text, and the eye is meant to read
    // them that way. On the 3dBBS terminal that stack becomes literal:
    //
    //   backdrop  the root frame - the back wall
    //   canvas    the full-screen animation canvas (starfield, plasma, rain)
    //   float     frames an effect spawns over it (avatars, the figlet box),
    //             so they drift in front of the backdrop rather than inside it
    //   card      the bordered form host - the login panel floats forward
    //   content   header, menu, message and prompt: the reading plane, kept
    //             nearest the glass so the lightbar and typed text stay crisp
    //
    // Ancestry decides the band, tree identity first at each hop, exactly as
    // the shell's text_depth_policy does: the form host is a child of the
    // canvas, so it has to match as itself before the walk reaches the canvas
    // and drags the whole panel to the back wall.
    // Layer index is the array index, and layer 0 must stay the glass.
    var DEPTH_BAND_ORDER = ['glass', 'content', 'card', 'float', 'canvas', 'backdrop'];
    var DEPTH_BANDS = {
        glass: 0.0,      // raw console output and anything unrecognized
        content: 0.08,   // the reading plane: header, menu, prompt, messages
        card: 0.22,      // the surface those sit on, a shallow relief behind them
        float: 0.5,      // frames an effect spawns over its canvas
        canvas: 0.85,    // the full-screen animation canvas
        backdrop: 1.0    // the root frame: the back wall
    };

    FutureLogin.prototype._depthBandFor = function (frame) {
        var node = frame;
        var hops;
        for (hops = 0; node && hops < 8; hops++) {
            if (node === this.headerFrame || node === this.headerSepFrame
                || node === this.menuFrame || node === this.msgFrame
                || node === this.promptFrame) return 'content';
            if (node === this.formHostFrame) return 'card';
            if (node === this.canvasFrame) return frame === this.canvasFrame ? 'canvas' : 'float';
            if (node === this.rootFrame) return 'backdrop';
            try { node = node.parent; } catch (e) { return 'glass'; }
        }
        return 'glass';
    };

    FutureLogin.prototype._initDepth = function () {
        if (!Scene3dMod || !Scene3dMod.supportsTextLayers(Scene3dVersion)) return;
        var cfg = opts.scene3d || {};
        if (cfg.text_depth === false) return;
        var spread = parseFloat(cfg.text_depth_spread);
        if (isNaN(spread)) spread = 3;
        if (spread < 0.5) spread = 0.5;
        if (spread > 8) spread = 8;
        var self = this;
        var depth = new Scene3dMod.TextDepthLayers({
            spread: spread,
            order: DEPTH_BAND_ORDER,
            depths: DEPTH_BANDS,
            bandFor: function (frame) { return self._depthBandFor(frame); },
            log: function (msg) { if (self.debug) try { log(LOG_DEBUG, 'future-login ' + msg); } catch (e) { } }
        });
        // Frames do not exist yet - bandFor reads them lazily, and the patch
        // only ever runs at cycle() time, which is later still.
        if (depth.install(typeof Display !== 'undefined' ? Display : null)) this.depth = depth;
    };

    FutureLogin.prototype._disposeDepth = function () {
        if (!this.depth) return;
        try { this.depth.dispose(); } catch (e) { }
        this.depth = null;
    };

    FutureLogin.prototype._initFrames = function () {
        try {
            var maxW = console.screen_columns, maxH = console.screen_rows;
            var termW = console.screen_columns, termH = console.screen_rows;
            var rw = Math.min(termW, maxW);
            var rh = Math.min(termH, maxH);
            var hostX = 2;
            var hostY = 3;
            var hostMarginRight = 1;
            var desiredContentW;
            var hostW;
            var contentW;
            var hostH;
            var contentX = hostX + 2;
            var headerY = hostY + 1;
            var menuY = hostY + 3;
            var mh = this.menuItems.length;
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
            this._pinCanvasAttr();

            desiredContentW = opts.menu_width && opts.menu_width > 10 ? opts.menu_width : 66;
            hostW = Math.min(this.rootFrame.width - hostX - hostMarginRight + 1, desiredContentW + 4);
            contentW = Math.max(1, hostW - 4);
            hostW = contentW + 4;
            hostH = mh + 6;

            this.formHostFrame = new Frame(hostX, hostY, hostW, hostH, UI.FORM_BG, this.canvasFrame);
            this.formHostFrame.open();
            this._drawFormHostBorder();

            this.headerFrame = new Frame(contentX, headerY, contentW, 1, UI.FORM_BG, this.formHostFrame);
            this.headerFrame.open();
            this.headerSepFrame = null;

            this.menuFrame = new Frame(contentX, menuY, contentW, mh, UI.MENU_LINE, this.formHostFrame);
            this.menuFrame.open();

            this.msgFrame = new Frame(contentX, menuY + mh, contentW, 1, UI.FORM_BG, this.formHostFrame);
            this.msgFrame.open();

            this.promptFrame = new Frame(contentX, menuY + mh + 1, contentW, 1, UI.FORM_BG, this.formHostFrame);
            this.promptFrame.open();
        } catch (e) {
            try { log(LOG_WARNING, 'future-login frames disabled: ' + e); } catch (ee) { }
            this.rootFrame = this.canvasFrame = this.formHostFrame = this.menuFrame = this.promptFrame = this.msgFrame = this.headerFrame = this.headerSepFrame = null;
        }
        this._renderMenu();
    };

    // --- Header ---------------------------------------------------------------
    // frame.js only sends cells whose glyph or colour changed, so a header tick
    // costs what it touches:
    //   scroll  every cell changes colour each tick (16 cells, ~7 bytes each)
    //   shine   static gradient, one bright cell sweeps across (2 cells a tick,
    //           nothing at all while it rests between sweeps)
    //   static  painted once, then silent
    FutureLogin.prototype._headerCells = function () {
        var t = this._headerText || 'Future Login Menu';
        if (this.headerFrame && t.length > this.headerFrame.width) t = t.substr(0, this.headerFrame.width);
        return t;
    };

    FutureLogin.prototype._paintHeader = function (offset, shineAt) {
        if (!this.headerFrame) return;
        var text = this._headerCells();
        if (!text) return;
        var plen = HEADER_GRADIENT.length;
        try {
            this.headerFrame.gotoxy(1, 1);
            for (var i = 0; i < text.length; i++) {
                var color = opts.header_gradient ? HEADER_GRADIENT[(offset + i) % plen] : UI.HEADER_FG;
                if (i === shineAt) color = WHITE;
                this.headerFrame.attr = BG_BLACK | color;
                this.headerFrame.putmsg(text.charAt(i));
            }
            this.headerFrame.cycle();
        } catch (e) { }
    };

    FutureLogin.prototype._renderHeader = function () {
        if (!this.headerFrame) return;
        try { this.headerFrame.clear(); } catch (e) { }
        this._paintHeader(this._headerGradOffset, -1);
        if (this.headerSepFrame) {
            try { this.headerSepFrame.clear(); } catch (e) { }
            var sep = '';
            if (!opts.transparent_menu) { sep = Array(this.headerSepFrame.width + 1).join('-'); }
            else { sep = Array(this.headerSepFrame.width + 1).join(' '); }
            this.headerSepFrame.gotoxy(1, 1); this.headerSepFrame.attr = LIGHTGRAY; this.headerSepFrame.putmsg(sep); this.headerSepFrame.cycle();
        }
    };

    FutureLogin.prototype._headerTick = function () {
        if (!this.headerFrame || this._headerMode === 'static') return;
        if (this._animationsPaused()) return;
        if (this._headerMode === 'shine') {
            var len = this._headerCells().length;
            this._headerShinePos = (this._headerShinePos + 1) % (len * 2);
            this._paintHeader(this._headerGradOffset, this._headerShinePos < len ? this._headerShinePos : -1);
            return;
        }
        this._headerGradOffset++;
        this._paintHeader(this._headerGradOffset, -1);
    };

    // --- Link tiers -----------------------------------------------------------
    // The server cannot see a slow link in its own buffers: the backlog sits in
    // the client's receive window, so our send queue stays near empty while the
    // user falls seconds behind (measured 2026-10-10 with a 5.6 KB/s reader:
    // send queue under 600 bytes the whole time). What can be measured is the
    // round trip of a cursor-position query, because the terminal only answers
    // once it has drawn everything queued ahead of the query. That is the lag
    // the user actually experiences, and it picks the tier:
    //   full    configured animation and header
    //   lite    cheap animation set at lite_fps, header in lite_header mode
    //   static  canvas frozen as drawn, header silent: zero bytes while idle
    var TIER_RANK = { full: 0, lite: 1, static: 2 };
    // Bytes the frame draw puts on the wire before the first probe (measured from captures, 2026-10-10).
    var INITIAL_DRAW_BYTES = 2800;

    FutureLogin.prototype._userIdleMs = function () { return Date.now() - this._lastKeyAt; };

    FutureLogin.prototype._animationsPaused = function () {
        if (this.tier === 'static') return true;
        if (opts.animations.idle_only && this._userIdleMs() < opts.animations.idle_grace_ms) return true;
        return false;
    };

    FutureLogin.prototype._animTick = function () {
        if (!this.animMgr || this._animationsPaused()) return;
        try { this.animMgr.tick(); } catch (e) { }
    };

    FutureLogin.prototype._animSwitch = function () {
        if (!this.animMgr || this.tier === 'static') return;
        try { this.animMgr.start(); } catch (e) { }
        this._bringFgFramesToTop();
    };

    FutureLogin.prototype._initTimer = function () {
        try { if (typeof Timer === 'undefined') load('event-timer.js'); } catch (e) { }
        if (typeof Timer !== 'function') { try { log(LOG_ERR, 'future-login: event-timer.js unavailable, animations off'); } catch (e) { } return; }
        var self = this;
        this._timer = new Timer();
        if (this.animMgr) {
            this._animFrameEvent = this._timer.addEvent(Math.max(1, Math.floor(1000 / this.animMgr.fps)), true, function () { self._animTick(); }, [], this);
            if (this.animMgr.interval > 0)
                this._animSwitchEvent = this._timer.addEvent(this.animMgr.interval * 1000, true, function () { self._animSwitch(); }, [], this);
        }
        this._headerEvent = this._timer.addEvent(Math.max(20, Math.floor(1000 / opts.header_fps)), true, function () { self._headerTick(); }, [], this);
        if (opts.link_probe && !this._tierForced)
            this._probeEvent = this._timer.addEvent(opts.link_probe_interval * 1000, true, function () { self._probeLink(false); }, [], this);
    };

    // Swap animations.lite.<name> values into (or back out of) the manager's effect options.
    FutureLogin.prototype._setLiteOverrides = function (on) {
        var m = this.animMgr; if (!m) return;
        var a = opts.animations;
        if (on) {
            if (!this._liteSaved) {
                this._liteSaved = {};
                for (var k in a) {
                    if (!Object.prototype.hasOwnProperty.call(a, k) || k.indexOf('lite.') !== 0) continue;
                    var name = k.substr(5);
                    this._liteSaved[name] = Object.prototype.hasOwnProperty.call(m.opts, name) ? m.opts[name] : undefined;
                    m.opts[name] = a[k];
                }
            }
        } else if (this._liteSaved) {
            for (var n in this._liteSaved) {
                if (!Object.prototype.hasOwnProperty.call(this._liteSaved, n)) continue;
                if (this._liteSaved[n] === undefined) delete m.opts[n]; else m.opts[n] = this._liteSaved[n];
            }
            this._liteSaved = null;
        }
    };

    FutureLogin.prototype._applyTier = function (tier, why) {
        if (!TIER_RANK.hasOwnProperty(tier) || tier === this.tier) return;
        var self = this;
        var prev = this.tier;
        var a = opts.animations;
        var headerFps = opts.header_fps;
        this.tier = tier;
        if (tier === 'full') {
            this._headerMode = opts.header_mode;
            if (this.animMgr) {
                this.animMgr.allowed = null;
                if (this._animFrameEvent) this._animFrameEvent.interval = Math.max(1, Math.floor(1000 / this.animMgr.fps));
                if (prev === 'lite') { this._setLiteOverrides(false); try { this.animMgr.start(); } catch (e) { } this._bringFgFramesToTop(); }
            }
        } else if (tier === 'lite') {
            this._headerMode = a.lite_header;
            headerFps = a.lite_header_fps;
            if (this.animMgr) {
                var allowed = parseAnimationNameList(a.lite_sequence).filter(function (n) { return !!self.animMgr.animations[n]; });
                this.animMgr.allowed = allowed.length ? allowed : null;
                if (this._animFrameEvent) this._animFrameEvent.interval = Math.max(1, Math.floor(1000 / a.lite_fps));
                // animations.lite.<option> overrides the effect option of the same name while in this tier
                // (e.g. lite.star_count = 12), so the cheap set can be the same effects with fewer cells.
                this._setLiteOverrides(true);
                // Re-init even if the current effect is allowed: the overrides only take hold at init.
                try { this.animMgr.start(allowed.indexOf(this.animMgr.prevName) >= 0 ? this.animMgr.prevName : undefined); } catch (e) { }
                this._bringFgFramesToTop();
            }
        } else {
            this._headerMode = 'static';
        }
        if (this._headerEvent) this._headerEvent.interval = Math.max(20, Math.floor(1000 / headerFps));
        try { log(prev ? LOG_INFO : LOG_DEBUG, 'future-login link tier ' + (prev || 'none') + ' -> ' + tier + (why ? ' (' + why + ')' : '')); } catch (e) { }
    };

    // One blocking cursor-position round trip. The core (ansi_getxy) gives up
    // after 5 s and hands any other keys it swallowed back to the input queue,
    // and a reply that arrives later is parsed by the core as a cursor report
    // and dropped, so it can never surface as an Escape keypress here.
    FutureLogin.prototype._probeLink = function (initial) {
        var p = this._probe;
        if (!opts.link_probe || p.disabled || this._tierForced) return;
        if (!(console.autoterm & USER_ANSI)) { p.disabled = true; return; } // never answered an escape query at connect
        if (!initial && this._userIdleMs() < 2000) return;                 // a typing user never waits on a probe
        var t0 = Date.now();
        var pos = null;
        try { pos = console.getxy(); } catch (e) { pos = null; }
        var lag = Date.now() - t0;
        if (!pos) {
            // Either a link more than 5 s behind or a terminal that ignores the query:
            // stop animating; after a second miss stop asking.
            p.timeouts++; p.goodStreak = 0;
            this._applyTier('static', 'cursor query unanswered after ' + lag + ' ms');
            if (p.timeouts >= 2) p.disabled = true;
            return;
        }
        p.lags.push(lag); if (p.lags.length > 8) p.lags.shift();
        var now = Date.now();
        if (initial) {
            // Nothing of ours has been consumed yet, so everything sent since connect (the
            // random ANSI plus the frame draw) is queued ahead of this query. Reply time over
            // that byte count is a bandwidth estimate, which is what should pick the opening
            // tier: a 56k caller is 2-3 s behind here, but can afford the lite tier.
            var queued = (js.global.__futureLoginArtBytes || 0) + INITIAL_DRAW_BYTES;
            var kbps = queued / Math.max(lag, 1);       // bytes per ms == KB/s
            var open = kbps >= opts.link_full_kbps ? 'full' : kbps >= opts.link_lite_kbps ? 'lite' : 'static';
            p.ceiling = open;
            p.ceilingUntil = now + 120000;
            this._applyTier(open, 'first probe: ' + queued + ' bytes drained in ' + lag + ' ms, ~' + kbps.toFixed(1) + ' KB/s');
            if (this.debug) { try { log(LOG_DEBUG, 'future-login link lag ' + lag + ' ms, tier ' + this.tier); } catch (e) { } }
            return;
        }
        if (lag >= opts.lag_lite_ms) {
            // Always land at least one tier below the one that produced this lag, and hold
            // that as a ceiling for a while: lite is cheap enough that its idle lag always
            // looks fine, so without the ceiling the probe would climb back up and flood the
            // link again every few readings.
            var target = lag >= opts.lag_slow_ms ? 'static' : 'lite';
            if (TIER_RANK[target] <= TIER_RANK[this.tier]) target = this.tier === 'full' ? 'lite' : 'static';
            p.ceiling = target;
            p.ceilingUntil = now + 120000;
            p.goodStreak = 0;
            this._applyTier(target, 'lag ' + lag + ' ms');
        } else {
            p.goodStreak++;
            if (now > p.ceilingUntil) p.ceiling = 'full';
            // Step up one tier at a time, only on a repeated good reading, never above the ceiling.
            if (initial || p.goodStreak >= 2) {
                var up = this.tier === 'static' ? 'lite' : 'full';
                if (TIER_RANK[up] >= TIER_RANK[p.ceiling]) {
                    this._applyTier(up, 'lag ' + lag + ' ms');
                    p.goodStreak = 0;
                }
            }
        }
        if (this.debug) { try { log(LOG_DEBUG, 'future-login link lag ' + lag + ' ms, tier ' + this.tier); } catch (e) { } }
    };

    FutureLogin.prototype._initAnimations = function () {
        if (!this.canvasFrame) return;
        if (opts.disable_animations || (opts.animations && opts.animations.disabled === true)) { this.animMgr = null; return; }
        try {
            var cfg = opts.animations || {};
            var managerOpts = {};
            var optName;
            var disabledMap = buildAnimationDisableMap(cfg.disable);
            var startName = cfg.start;
            // Normalize sequence (comma/space separated string -> array)
            var seq = parseAnimationNameList(cfg.sequence || []);
            if (disabledMap && seq.length) {
                seq = seq.filter(function (name) {
                    return !disabledMap[normalizeAnimationName(name)];
                });
            }
            if (startName && disabledMap[normalizeAnimationName(startName)]) startName = null;
            for (optName in cfg) {
                if (Object.prototype.hasOwnProperty.call(cfg, optName)) managerOpts[optName] = cfg[optName];
            }
            managerOpts.sequence = seq;
            managerOpts.switch_interval = cfg.switch_interval || 45;
            managerOpts.clear_on_switch = cfg.clear_on_switch;
            managerOpts.debug = cfg.debug;
            managerOpts.fps = cfg.fps || (cfg.min_ms_per_tick ? Math.max(1, Math.floor(1000 / cfg.min_ms_per_tick)) : undefined);
            managerOpts.random = cfg.random === true || cfg.random === 1 || /^(true|yes|on)$/i.test(String(cfg.random || ''));

            var manager = new CanvasAnimations.AnimationManager(this.canvasFrame, managerOpts);
            registerAnimation(manager, 'tvstatic', CanvasAnimations.TvStatic, ['tv_static'], disabledMap);
            registerAnimation(manager, 'matrix', CanvasAnimations.MatrixRain, ['matrix_rain'], disabledMap);
            registerAnimation(manager, 'life', CanvasAnimations.Life, null, disabledMap);
            registerAnimation(manager, 'starfield', CanvasAnimations.Starfield, null, disabledMap);
            registerAnimation(manager, 'fireflies', CanvasAnimations.Fireflies, null, disabledMap);
            registerAnimation(manager, 'sine_wave', CanvasAnimations.SineWave, ['sinewave'], disabledMap);
            registerAnimation(manager, 'comet_trails', CanvasAnimations.CometTrails, ['comettrails'], disabledMap);
            registerAnimation(manager, 'plasma', CanvasAnimations.Plasma, null, disabledMap);
            registerAnimation(manager, 'fireworks', CanvasAnimations.Fireworks, null, disabledMap);
            registerAnimation(manager, 'aurora', CanvasAnimations.Aurora, null, disabledMap);
            registerAnimation(manager, 'fire_smoke', CanvasAnimations.FireSmoke, ['firesmoke'], disabledMap);
            registerAnimation(manager, 'ocean_ripple', CanvasAnimations.OceanRipple, ['oceanripple'], disabledMap);
            registerAnimation(manager, 'lissajous', CanvasAnimations.LissajousTrails, ['lissajous_trails'], disabledMap);
            registerAnimation(manager, 'lightning', CanvasAnimations.LightningStorm, ['lightning_storm'], disabledMap);
            registerAnimation(manager, 'tunnel', CanvasAnimations.RecursiveTunnel, ['recursive_tunnel'], disabledMap);
            registerAnimation(manager, 'figlet_message', CanvasAnimations.FigletMessage, ['figlet'], disabledMap);
            if (AvatarsMod && AvatarsMod.AvatarsFloat) registerAnimation(manager, 'avatars', AvatarsMod.AvatarsFloat, ['avatars_float'], disabledMap);
            if (manager.opts.random) {
                // Immediately start a random animation
                manager.start();
            } else if (startName) {
                manager.start(startName);
                if (seq && seq.length) {
                    var idx = seq.indexOf(startName);
                    if (idx >= 0) manager._seqIndex = idx + 1;
                }
            } else if (seq && seq.length) {
                manager.start(seq[0]);
                manager._seqIndex = 1;
            }
            this.animMgr = manager;
        } catch (e) { this.animMgr = null; }
    };

    // frame.js reports a blank cell with the frame's *current* attr. An effect that sets
    // attr before each glyph and then clear()s leaves every blank cell of the canvas looking
    // changed whenever the last colour used differs from the previous tick, so the whole
    // 80x24 of spaces goes down the wire again (measured 2026-10-10: ~2.6 KB per tick, the
    // bulk of every effect's cost). Resetting the canvas attr right before each flush makes
    // blank cells compare equal, and only cells an effect actually drew are sent.
    FutureLogin.prototype._pinCanvasAttr = function () {
        var canvas = this.canvasFrame;
        if (!canvas) return;
        var baseAttr = canvas.attr;
        var disp = canvas.__properties__ && canvas.__properties__.display;
        if (!disp || typeof disp.cycle !== 'function' || disp.__futureLoginPinned) return;
        var origCycle = disp.cycle;
        disp.cycle = function () { canvas.attr = baseAttr; return origCycle.apply(this, arguments); };
        disp.__futureLoginPinned = true;
        // Frame.clear() calls display.invalidate(), which wipes the display's memory of what is
        // on screen and resends all 1920 cells, form included (measured: 2.8 KB per clear, and
        // starfield/fireflies/comets clear every tick). Blank only the cells that hold data.
        canvas.clear = function (attr) {
            if (attr) this.attr = attr;
            var rows = this.__properties__.data;
            for (var y in rows) {
                if (!rows[y]) continue;
                for (var x in rows[y]) {
                    var c = rows[y][x];
                    if (c && (c.ch !== undefined || c.attr !== undefined)) this.clearData(Number(x), Number(y), false);
                }
            }
            this.__position__.offset.x = 0;
            this.__position__.offset.y = 0;
            this.home();
        };
    };

    FutureLogin.prototype._renderMenu = function () {
        var selChanged = this._lastMenuIndexDrawn !== this.menuIndex;
        var f = this.menuFrame;
        if (!f) return;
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

    FutureLogin.prototype._menuPartsForIndex = function (i) {
        var it = this.menuItems[i];
        var label = it.label;
        var hk = it.hotkey;
        var idx = hk ? label.toLowerCase().indexOf(hk.toLowerCase()) : -1;
        return {
            number: String(i + 1) + ') ',
            prefix: idx >= 0 ? label.substring(0, idx) : label,
            hotkey: idx >= 0 ? label.charAt(idx) : '',
            suffix: idx >= 0 ? label.substring(idx + 1) : ''
        };
    };

    FutureLogin.prototype._drawTextClipped = function (frame, row, startCol, text, attr) {
        var remaining;
        if (!text || startCol > frame.width) return startCol;
        remaining = frame.width - startCol + 1;
        if (remaining < 1) return startCol;
        if (text.length > remaining) text = text.substr(0, remaining);
        frame.gotoxy(startCol, row);
        frame.attr = attr;
        frame.putmsg(text);
        return startCol + text.length;
    };

    FutureLogin.prototype._lineTextForIndex = function (i) {
        var parts = this._menuPartsForIndex(i);
        return parts.number + parts.prefix + parts.hotkey + parts.suffix;
    };

    FutureLogin.prototype._drawMenuLine = function (i, selected, registerHotspot) {
        if (!this.menuFrame || i < 0 || i >= this.menuItems.length) return;
        var f = this.menuFrame;
        var row = 1 + i;
        var parts = this._menuPartsForIndex(i);
        var fillAttr = selected ? UI.LIGHTBAR_BG : UI.MENU_LINE;
        var textAttr = selected ? UI.LIGHTBAR_BG : UI.MENU_LINE;
        var hotkeyAttr = selected ? UI.MENU_SELECTED_HOTKEY : UI.MENU_HOTKEY;
        var col = 1;
        var abs;

        f.gotoxy(1, row);
        f.attr = fillAttr;
        f.putmsg(Array(f.width + 1).join(' '));

        col = this._drawTextClipped(f, row, col, parts.number, hotkeyAttr);
        col = this._drawTextClipped(f, row, col, parts.prefix, textAttr);
        if (parts.hotkey) {
            col = this._drawTextClipped(f, row, col, parts.hotkey, hotkeyAttr);
        }
        this._drawTextClipped(f, row, col, parts.suffix, textAttr);
        if (registerHotspot) {
            if (typeof console.add_hotspot === 'function') {
                var hotkey = this.menuItems[i].hotkey;
                abs = getAbsoluteFramePosition(f);
                var p = { hotkey: hotkey, hungry: true, x: abs.x, y: abs.y + i - 1, stop_x: abs.x + f.width - 1 };
                try {
                    console.add_hotspot(p.hotkey, p.hungry, p.x, p.stop_x, p.y);
                } catch (err) {
                    console.log('ERRROR ADDING HOTSPOT', JSON.stringify(err));
                }
            }
        }
    };

    FutureLogin.prototype._drawStatusLine = function () {
        if (!this.msgFrame) return;
        this._showMessage(this.lastStatus ? '[' + this.lastStatus + ']' : '', UI.STATUS_FG);
    };

    FutureLogin.prototype._bringFgFramesToTop = function () {
        if (this.formHostFrame) this.formHostFrame.top();
        if (this.msgFrame) this.msgFrame.top();
        if (this.promptFrame) this.promptFrame.top();
        if (this.menuFrame) this.menuFrame.top();
        if (this.headerSepFrame) this.headerSepFrame.top();
        if (this.headerFrame) this.headerFrame.top();
    }
    FutureLogin.prototype._closeFrames = function () {
        function safeClose(fr) { try { if (fr) fr.clear(); fr.close(); } catch (e) { } }
        safeClose(this.promptFrame);
        safeClose(this.msgFrame);
        safeClose(this.menuFrame);
        safeClose(this.headerFrame);
        safeClose(this.headerSepFrame);
        safeClose(this.formHostFrame);
        safeClose(this.canvasFrame);
        safeClose(this.rootFrame);
        this.promptFrame = this.msgFrame = this.menuFrame = this.headerFrame = this.headerSepFrame = this.formHostFrame = this.canvasFrame = this.rootFrame = null;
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
        try { if (!this._headerDrawn) { this._renderHeader(); this._headerDrawn = true; } if (this.formHostFrame) this.formHostFrame.top(); if (this.headerFrame) this.headerFrame.top(); if (this.headerSepFrame) this.headerSepFrame.top(); if (this.menuFrame) this.menuFrame.top(); if (this.promptFrame) this.promptFrame.top(); } catch (e) { }
        // First probe: everything drawn so far (random ANSI, frames) is queued ahead of
        // the query, so this one reading says how far behind this link already is.
        this._probeLink(true);
        while (!this.done) {
            this._readKeyboardInput();                                   // waits up to inputPollMs for a key
            try { if (this._timer) this._timer.cycle(); } catch (e) { } // animation, header and probe events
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
