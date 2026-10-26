// Runs dist/login.js under jsexec with stub bbs/client/console objects, so the
// Synchronet adapter (matchuser, File, directory, md5, store, sbbs.ini,
// linkspeed.js, user_policy.js) is exercised on the real engine.
//   jsexec scripts/jsexec-stub.js
// The scripted keys: space dismisses the art, four Rights reach "Hang up",
// Enter opens the panel, Down picks "Yes, hang up", Enter.
var calls = [];
var out = '';
var hotspots = 0;
var reads = 0;
var keys = ' \x06\x06\x06\x06\r\n\r';
bbs = {
	online: 1, sys_status: 0, node_num: 1,
	login: function (n) { calls.push('login ' + n); return false; },
	logon: function () { calls.push('logon'); return true; },
	logout: function () { calls.push('logout'); },
	hangup: function () { calls.push('hangup'); this.online = 0; },
	text: function () { return ''; }
};
client = { ip_address: '127.0.0.1', host_name: 'stub', protocol: 'STUB', port: 0 };
console = {
	screen_columns: 80, screen_rows: 24, autoterm: 2, cterm_version: 0, terminal: 'stub',
	max_socket_inactivity: 300, mouse_mode: 0, charset: 'CP437',
	write: function (s) { out += s; },
	print: function (s) { out += s; },
	clear: function () { out += '\x1b[2J'; },
	gotoxy: function () { },
	inkey: function (mode, timeout) {
		if (++reads > 600) { bbs.online = 0; return ''; }
		if (!keys.length) return '';
		var c = keys.charAt(0); keys = keys.substr(1); return c;
	},
	getbyte: function () { return null; },
	ungetstr: function (s) { keys = s + keys; return true; },
	getxy: function () { return null; },
	add_hotspot: function () { hotspots++; },
	clear_hotspots: function () { },
	term_supports: function () { return true; }
};
load('/sbbs/xtrn/future-login/dist/login.js');
writeln('stub calls: ' + calls.join(', ') + ' | reads=' + reads + ' | bytes=' + out.length + ' | hotspots=' + hotspots);
writeln('store: ' + (file_exists('/sbbs/data/future-login/state.json') ? 'written' : 'missing'));
var sgr = out.match(/\x1b\[[0-9;]*m/g) || [];
var bright = 0; for (var i = 0; i < sgr.length; i++) if (/;4[89]m|\?33h/.test(sgr[i])) bright++;
writeln('sgr=' + sgr.length + ' brightbg=' + bright + ' hasHint=' + (out.indexOf('Name or email') >= 0) + ' hasBadge=' + (out.indexOf('sysop') >= 0));
if (calls.indexOf('hangup') < 0) exit(1);
