// Regression harness for /sbbs/mods/load/scene3d.js text depth layers, run against the REAL
// frame.js - scene3d patches Display.prototype, so an upstream frame.js change
// is exactly what this is here to catch.
//
//   /sbbs/exec/jsexec -c /sbbs/ctrl /sbbs/xtrn/future-login/test-scene3d.js
//
// jsexec has no `console`, so we stand one up before loading frame.js and record
// everything the Display patch writes.
var console = {
    screen_columns: 40,
    screen_rows: 12,
    _out: '',
    _attr: undefined,
    cterm_version: 1332,
    write: function (s) { this._out += s; },
    gotoxy: function (x, y) { this._out += '\x1b[' + y + ';' + x + 'H'; },
    cleartoeol: function () { this._out += '\x1b[K'; },
    clear: function () { }
};
console.__defineSetter__('attributes', function (a) {
    this._attr = a;
    if (a !== undefined) this._out += '\x1b[' + a + 'm';
});
console.__defineGetter__('attributes', function () { return this._attr; });

load('sbbsdefs.js');
load('frame.js');
var S = load('/sbbs/mods/load/scene3d.js');

var fails = 0;
function eq(name, got, want) {
    if (String(got) !== String(want)) { fails++; print('FAIL ' + name + ': got ' + JSON.stringify(String(got)) + ' want ' + JSON.stringify(String(want))); }
    else print('ok   ' + name);
}

// --- a login-shaped frame tree -------------------------------------------
var root = new Frame(1, 1, 40, 12, BG_BLACK | LIGHTGRAY); root.open();
var canvas = new Frame(1, 1, 40, 12, BG_BLACK | LIGHTGRAY, root); canvas.open();
var host = new Frame(2, 3, 20, 6, BG_BLACK | LIGHTGRAY, canvas); host.open();
var menu = new Frame(4, 5, 12, 2, BG_BLACK | LIGHTGRAY, host); menu.open();
var avatar = new Frame(30, 2, 4, 1, BG_BLACK | LIGHTGRAY, canvas); avatar.open();

function bandFor(frame) {
    var node = frame;
    for (var hops = 0; node && hops < 8; hops++) {
        if (node === menu) return 'content';
        if (node === host) return 'card';
        if (node === canvas) return frame === canvas ? 'canvas' : 'float';
        if (node === root) return 'backdrop';
        node = node.parent;
    }
    return 'glass';
}

var depth = new S.TextDepthLayers({
    spread: 3, bandFor: bandFor,
    order: ['glass', 'content', 'card', 'float', 'canvas', 'backdrop'],
    depths: { glass: 0, content: 0.08, card: 0.22, float: 0.5, canvas: 0.85, backdrop: 1.0 }
});
eq('install', depth.install(Display), 'true');

// The depth table lands at install time: 16 defines, glass first.
var table = console._out;
eq('table has 16 entries', table.split('*z').length - 1, 16);
eq('table layer0 = glass', table.indexOf('\x1b[=0;0*z') >= 0, 'true');
eq('table layer1 = content', table.indexOf('\x1b[=1;24*z') >= 0, 'true');
eq('table layer5 = backdrop', table.indexOf('\x1b[=5;300*z') >= 0, 'true');

// --- paint, then read back which layer each glyph was written at ----------
console._out = '';
canvas.clear(); canvas.gotoxy(1, 1); canvas.putmsg('CCCC');
host.clear(); host.gotoxy(1, 1); host.putmsg('HHHH');
menu.clear(); menu.gotoxy(1, 1); menu.putmsg('MMMM');
avatar.clear(); avatar.gotoxy(1, 1); avatar.putmsg('AAAA');
root.cycle();

/** Walk the stream tracking CSI = Ps z; return {char: layer} for our markers. */
function layersOf(stream) {
    var seen = {};
    var layer = 0;
    var i = 0;
    while (i < stream.length) {
        var c = stream.charAt(i);
        if (c === '\x1b') {
            var m = /^\x1b\[([0-9;=]*)([a-zA-Z*@])/.exec(stream.substring(i));
            if (m) {
                var sel = /^=([0-9]+)$/.exec(m[1]);
                if (sel && m[2] === 'z') layer = parseInt(sel[1], 10);
                i += m[0].length;
                continue;
            }
            i++;
            continue;
        }
        if (c >= 'A' && c <= 'Z') { if (seen[c] === undefined) seen[c] = layer; else if (seen[c] !== layer) seen[c] = 'MIXED(' + seen[c] + ',' + layer + ')'; }
        i++;
    }
    return seen;
}

var painted = layersOf(console._out);
eq('canvas text at layer 4', painted['C'], 4);
eq('float text at layer 3', painted['A'], 3);
eq('card text at layer 2', painted['H'], 2);
eq('content text at layer 1', painted['M'], 1);
eq('stream returns to glass', /\x1b\[=0z$/.test(console._out), 'true');

// --- the layer joins the cell diff ---------------------------------------
// A blank cell in the host that matches the blank canvas cell underneath it
// must still repaint when the host takes it over, or it keeps the back-wall
// depth and punches a hole in the panel.
console._out = '';
root.cycle();
eq('idle cycle is silent', console._out, '');

console._out = '';
var wide = new Frame(2, 3, 20, 6, BG_BLACK | LIGHTGRAY, canvas);
wide.open();
wide.top();
root.cycle();
var restacked = console._out;
eq('restack over identical blanks still emits', restacked.length > 0, 'true');

// --- dispose restores frame.js and flattens the table ---------------------
console._out = '';
depth.dispose();
eq('dispose flattens all 16', console._out.split('*z').length - 1, 16);
eq('dispose selects glass first', console._out.indexOf('\x1b[=0z') === 0, 'true');
eq('dispose zeroes layer 5', console._out.indexOf('\x1b[=5;0*z') >= 0, 'true');
eq('cycle restored', Display.prototype.cycle.toString().indexOf('__getUpdateList__') > 0, 'true');

console._out = '';
menu.clear(); menu.gotoxy(1, 1); menu.putmsg('ZZZZ');
root.cycle();
eq('no layer selects after dispose', /\x1b\[=[0-9]+z/.test(console._out), 'false');

print(fails ? ('FAILED ' + fails) : 'ALL DEPTH TESTS PASSED');
exit(fails ? 1 : 0);
