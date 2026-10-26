"use strict";
(function() {
  // node_modules/tslib/tslib.es6.mjs
  var __assign = function() {
    __assign = Object.assign || function __assign2(t) {
      for (var s, i = 1, n = arguments.length; i < n; i++) {
        s = arguments[i];
        for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p)) t[p] = s[p];
      }
      return t;
    };
    return __assign.apply(this, arguments);
  };

  // build/core/std.js
  function repeat(s, n) {
    var out = "";
    for (var i = 0; i < n; i++)
      out += s;
    return out;
  }
  function trim(s) {
    return String(s === void 0 || s === null ? "" : s).replace(/^\s+|\s+$/g, "");
  }
  function find(list, pred) {
    for (var i = 0; i < list.length; i++) {
      var v = list[i];
      if (pred(v))
        return v;
    }
    return null;
  }
  function distance(a, b) {
    var d = [];
    for (var i = 0; i <= a.length; i++) {
      d[i] = [i];
      for (var j = 1; j <= b.length; j++) {
        var row = d[i];
        if (i === 0)
          row[j] = j;
        else {
          var prev = d[i - 1];
          row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
        }
      }
    }
    return d[a.length][b.length];
  }
  function wrap(text, width) {
    var out = [];
    var paragraphs = String(text).split("\n");
    for (var p = 0; p < paragraphs.length; p++) {
      var words = paragraphs[p].split(" ");
      var cur = "";
      for (var i = 0; i < words.length; i++) {
        var w = words[i];
        if (!w)
          continue;
        if (cur.length && cur.length + 1 + w.length > width) {
          out.push(cur);
          cur = w;
        } else
          cur = cur ? cur + " " + w : w;
      }
      out.push(cur);
    }
    return out;
  }
  function maskEmail(e) {
    var at = e.indexOf("@");
    if (at < 2)
      return e;
    return e.charAt(0) + repeat("*", Math.max(1, at - 2)) + e.charAt(at - 1) + e.substr(at);
  }
  function leetHandle(name) {
    return trim(name).toLowerCase().replace(/e/g, "3").replace(/o/g, "0").replace(/\s+/g, ".");
  }

  // build/core/login.js
  var DEFAULT_CORE_OPTIONS = {
    maxTries: 3,
    nudgeSeconds: 8,
    allowGuest: false,
    resetMinutes: 15,
    maxMissesPerIp: 12,
    sysopMessagesPerHour: 3,
    sysopHandle: "",
    sysopSecret: ""
  };
  var LoginCore = (
    /** @class */
    (function() {
      function LoginCore2(rt, opts) {
        this.rt = rt;
        this.mode = "name";
        this.modeAt = 0;
        this.field = "";
        this.acct = null;
        this.attempts = 0;
        this.msg = "";
        this.msgKind = "";
        this.ev = null;
        this.evAt = 0;
        this.lastName = "";
        this.panel = null;
        this.sel = 0;
        this.nudged = false;
        this.lastKeyAt = 0;
        this.handoff = null;
        this.acceptedPassword = "";
        this.sysopMode = false;
        this.audio = null;
        this.listeners = [];
        this.dirty = true;
        this.opts = __assign(__assign({}, DEFAULT_CORE_OPTIONS), opts || {});
        this.handle = this.opts.sysopHandle || leetHandle(rt.board.sysopName);
        this.modeAt = rt.clock.now();
        this.lastKeyAt = this.modeAt;
      }
      LoginCore2.prototype.on = function(fn) {
        this.listeners.push(fn);
      };
      LoginCore2.prototype.bar = function() {
        var _this = this;
        var items = [
          { id: "signin", label: "Sign in", act: null },
          { id: "new", label: "New here", act: function() {
            return _this.startSignup();
          } },
          { id: "stuck", label: "Can't get in", act: function() {
            return _this.openPanel("stuck");
          } },
          { id: "about", label: "What's this?", act: function() {
            return _this.openPanel("about");
          } }
        ];
        if (this.opts.allowGuest && this.rt.accounts.guestExists())
          items.push({ id: "guest", label: "Guest", act: function() {
            return _this.loginGuest();
          } });
        items.push({ id: "bye", label: "Hang up", act: function() {
          return _this.openPanel("bye");
        } });
        if (this.audio && this.audio.supported())
          items.push({ id: "mute", label: this.audio.muted() ? "Unmute" : "Mute", act: function() {
            if (_this.audio)
              _this.audio.toggle();
            _this.dirty = true;
          } });
        items.push({ id: "sysop", label: "sysop " + this.handle, act: function() {
          return _this.openPanel("contact");
        } });
        return items;
      };
      LoginCore2.prototype.now = function() {
        return this.rt.clock.now();
      };
      LoginCore2.prototype.setMode = function(m) {
        this.mode = m;
        this.modeAt = this.now();
        this.dirty = true;
      };
      LoginCore2.prototype.emit = function(e) {
        this.ev = e;
        this.evAt = this.now();
        this.dirty = true;
        for (var i = 0; i < this.listeners.length; i++)
          this.listeners[i](e);
      };
      LoginCore2.prototype.say = function(text, kind) {
        this.msg = text;
        this.msgKind = kind;
        this.dirty = true;
      };
      LoginCore2.prototype.idleSeconds = function() {
        return (this.now() - this.lastKeyAt) / 1e3;
      };
      LoginCore2.prototype.tick = function() {
        if (this.mode === "name" && !this.panel && !this.field && !this.nudged && this.idleSeconds() >= this.opts.nudgeSeconds) {
          this.nudged = true;
          this.openPanel("nudge");
          this.emit("nudge");
        }
      };
      LoginCore2.prototype.findAccount = function(s) {
        s = trim(s);
        if (!s)
          return null;
        if (s.indexOf("@") > 0)
          return this.rt.accounts.findByEmail(s);
        return this.rt.accounts.findByAlias(s);
      };
      LoginCore2.prototype.suggest = function(s) {
        s = trim(s).toLowerCase();
        if (s.length < 3)
          return null;
        var names = this.rt.accounts.aliases();
        var best = null, bd = 3;
        for (var i = 0; i < names.length; i++) {
          var n = names[i];
          if (Math.abs(n.length - s.length) > 2)
            continue;
          var d = distance(s, n.toLowerCase());
          if (d < bd) {
            bd = d;
            best = n;
          }
        }
        return best ? this.rt.accounts.findByAlias(best) : null;
      };
      LoginCore2.prototype.ipState = function() {
        return this.rt.store.ip(this.rt.client.ip);
      };
      LoginCore2.prototype.saveIp = function(st) {
        this.rt.store.setIp(this.rt.client.ip, st);
      };
      LoginCore2.prototype.submitName = function() {
        var n = trim(this.field);
        if (!n) {
          this.say("type your name or email first, or use the arrows below", "info");
          return;
        }
        this.lastName = n;
        this.field = "";
        this.dirty = true;
        var lower = n.toLowerCase();
        if (lower === "new") {
          this.startSignup();
          return;
        }
        if (n === "?") {
          this.openPanel("nudge");
          return;
        }
        if (this.opts.sysopSecret && n === this.opts.sysopSecret) {
          this.sysopMode = true;
          this.say("sysop test keys on: [ ] view  { } tier  \\ color  = probes", "info");
          return;
        }
        var a = this.findAccount(n);
        if (!a) {
          this.say("", "");
          this.emit("notfound");
          this.openPanel("notfound", n);
          return;
        }
        if (a.disabled) {
          this.acct = a;
          this.emit("notfound");
          this.openPanel("disabled");
          return;
        }
        this.acceptAccount(a, n.indexOf("@") > 0 ? "that email is the account " + a.alias : "");
      };
      LoginCore2.prototype.acceptAccount = function(a, note) {
        this.acct = a;
        this.attempts = 0;
        this.field = "";
        this.say(note || a.alias + " found. Now your password", "ok");
        this.setMode("password");
        this.emit("found");
      };
      LoginCore2.prototype.submitPass = function() {
        var a = this.acct;
        var pw = this.field;
        this.field = "";
        if (pw && this.rt.accounts.checkPassword(a, pw)) {
          if (!this.rt.accounts.login(a, pw)) {
            this.say("login failed. Message the sysop", "bad");
            this.emit("badpass");
            return;
          }
          this.acceptedPassword = pw;
          this.signedIn();
          return;
        }
        this.attempts++;
        var st = this.ipState();
        st.misses = (st.misses || 0) + 1;
        this.saveIp(st);
        if (st.misses >= this.opts.maxMissesPerIp) {
          this.say("too many tries from this address. Call back later", "bad");
          this.emit("locked");
          this.finish("hangup");
          return;
        }
        if (this.attempts === 1)
          this.say("not it. Passwords here aren't case-sensitive", "bad");
        else if (this.attempts === 2) {
          this.say("still not it. Forgot it? Pick Can't get in below", "bad");
          this.sel = this.barIndex("stuck");
        } else {
          this.say("", "");
          this.emit("badpass");
          this.openPanel("stuck");
          return;
        }
        this.emit("badpass");
      };
      LoginCore2.prototype.barIndex = function(id) {
        var items = this.bar();
        for (var i = 0; i < items.length; i++)
          if (items[i].id === id)
            return i;
        return 0;
      };
      LoginCore2.prototype.signedIn = function() {
        this.panel = null;
        this.say("welcome back, " + this.acct.alias, "ok");
        this.setMode("success");
        this.emit("success");
      };
      LoginCore2.prototype.finish = function(h) {
        this.panel = null;
        this.handoff = h;
        this.setMode("handoff");
        this.emit("handoff");
      };
      LoginCore2.prototype.startSignup = function() {
        this.say("opening signup", "info");
        this.emit("new");
        this.finish("signup");
      };
      LoginCore2.prototype.loginGuest = function() {
        if (!this.rt.accounts.loginGuest()) {
          this.say("guest access is not available right now", "bad");
          return;
        }
        this.say("welcome, guest", "ok");
        this.setMode("success");
        this.emit("success");
        this.handoff = "guest";
      };
      LoginCore2.prototype.backToName = function() {
        this.acct = null;
        this.field = "";
        this.attempts = 0;
        this.sel = 0;
        this.say("", "");
        this.setMode("name");
        this.emit("back");
      };
      LoginCore2.prototype.openPanel = function(id, ctx) {
        var spec = this.panelSpec(id, ctx);
        var p = { id: id, title: spec.title, say: spec.say, body: spec.body, fields: spec.fields || [], items: spec.items, focus: 0, note: "" };
        this.panel = p;
        this.dirty = true;
        this.emit("panel");
      };
      LoginCore2.prototype.closePanel = function() {
        this.panel = null;
        this.dirty = true;
        this.emit("panelclose");
      };
      LoginCore2.prototype.it = function(label, act) {
        return { label: label, act: act };
      };
      LoginCore2.prototype.go = function(id, ctx) {
        var _this = this;
        return function() {
          return _this.openPanel(id, ctx);
        };
      };
      LoginCore2.prototype.fld = function(label, max, mask, init, submit) {
        var f = { label: label, max: max, mask: mask, value: init };
        if (submit)
          f.submit = submit;
        return f;
      };
      LoginCore2.prototype.panelSpec = function(id, ctx) {
        var _this = this;
        var H = this.handle, a = this.acct, b = this.rt.board;
        var close = function() {
          return _this.closePanel();
        };
        switch (id) {
          case "nudge":
            return {
              title: "First time here?",
              say: "First time here? I can help.",
              body: ["Type your name and press Enter to sign in.", "New, or stuck? Pick one of these:"],
              items: [
                this.it("I'm new here", function() {
                  return _this.startSignup();
                }),
                this.it("What is this place?", this.go("about")),
                this.it("I can't get in", this.go("stuck")),
                this.it("Message the sysop, " + H, this.go("contact")),
                this.it("Back to sign in", close)
              ]
            };
          case "notfound": {
            var name = String(ctx || ""), sug_1 = this.suggest(name), items = [];
            if (sug_1)
              items.push(this.it("Yes, I am " + sug_1.alias, function() {
                _this.closePanel();
                _this.acceptAccount(sug_1, "");
              }));
            items.push(this.it("Try a different name", close), this.it("I signed up with my email", function() {
              _this.closePanel();
              _this.say("type the email you signed up with", "info");
            }), this.it("I'm new here", function() {
              return _this.startSignup();
            }), this.it("Message the sysop", this.go("contact", { name: name })));
            return {
              title: "No one by that name",
              say: '"' + name + '"? Not on my list.',
              body: ['There is no account called "' + name + '".', sug_1 ? "Did you mean " + sug_1.alias + "?" : "Names aren't case-sensitive. Your email works too."],
              items: items
            };
          }
          case "disabled":
            return {
              title: "Account disabled",
              say: "That account is closed.",
              body: [(a ? a.alias : "That account") + " is disabled. Only the sysop can", "reopen it. Leave a message and say how to reach you."],
              items: [this.it("Message the sysop", this.go("contact", { name: a ? a.alias : "", msg: "My account says it is disabled. " })), this.it("Back", function() {
                return _this.backToName();
              })]
            };
          case "stuck":
            return {
              title: "Can't get in?",
              say: "Let's sort it out.",
              body: a ? ["Account: " + a.alias, "What is going on?"] : ["What is going on?"],
              items: [
                this.it("I forgot my password", this.go("recover")),
                this.it("I forgot my name", this.go("forgotname")),
                this.it("It says my account is disabled", this.go("contact", { msg: "My account says it is disabled. " })),
                this.it("Message the sysop", this.go("contact")),
                this.it(a ? "Try the password again" : "Back", close)
              ]
            };
          case "recover": {
            if (!a)
              return {
                title: "Reset your password",
                say: "Whose account is it?",
                body: ["Type your name or the email you signed up with."],
                fields: [this.fld("Name or email", 30, false, "", function(v, p) {
                  var f = _this.findAccount(v);
                  if (!f) {
                    p.note = "No account matches that. Try again, or message the sysop.";
                    _this.emit("invalid");
                    _this.dirty = true;
                    return;
                  }
                  _this.acct = f;
                  _this.mode = "password";
                  _this.openPanel("recover");
                })],
                items: [this.it("Message the sysop", this.go("contact")), this.it("Back", close)]
              };
            if (!a.email)
              return {
                title: "Reset your password",
                say: "Hm. No email on file.",
                body: [a.alias + " has no email on file, so a reset code", "has nowhere to go. The sysop can reset it for", "you. Leave a message and say how to reach you."],
                items: [this.it("Message the sysop", this.go("contact", { name: a.alias, msg: "Please reset the password for " + a.alias + ". " })), this.it("Back", close)]
              };
            return {
              title: "Reset your password",
              say: "I will email you a code.",
              body: ["We will email a 6-digit code to", "    " + maskEmail(a.email), "The code works for " + this.opts.resetMinutes + " minutes."],
              items: [
                this.it("Send the code", function() {
                  return _this.sendCode();
                }),
                this.it("That's not my email any more", this.go("contact", { name: a.alias, msg: "My email changed. Please help me reset " + a.alias + ". " })),
                this.it("Back", close)
              ]
            };
          }
          case "code": {
            var acct = a;
            return {
              title: "Check your email",
              say: "The code, please.",
              body: ["We sent a code to " + maskEmail(acct.email) + ".", "It can take a minute. Check spam too."],
              fields: [this.fld("Code", 6, false, "", function(v, p) {
                return _this.checkCode(trim(v), p);
              })],
              items: [this.it("Send a new code", function() {
                return _this.sendCode();
              }), this.it("Message the sysop", this.go("contact", { name: acct.alias })), this.it("Back", close)]
            };
          }
          case "newpass": {
            var acct_1 = a;
            var p1_1 = this.fld("New password", 20, true, "");
            var p2_1 = this.fld("Type it again", 20, true, "", function(v, p) {
              var problem = _this.rt.accounts.passwordProblem(acct_1, p1_1.value);
              if (problem)
                p.note = problem;
              else if (v !== p1_1.value)
                p.note = "Those two don't match. Try again.";
              else {
                if (!_this.rt.accounts.setPassword(acct_1, p1_1.value) || !_this.rt.accounts.login(acct_1, p1_1.value)) {
                  p.note = "Could not save that. Message the sysop.";
                  _this.emit("invalid");
                  _this.dirty = true;
                  return;
                }
                _this.rt.store.setReset(acct_1.alias, null);
                _this.acceptedPassword = p1_1.value;
                _this.emit("accepted");
                _this.signedIn();
                return;
              }
              p1_1.value = "";
              p2_1.value = "";
              p.focus = 0;
              _this.emit("invalid");
              _this.dirty = true;
            });
            return { title: "Choose a new password", say: "Pick a new one.", body: ["Same rules as signup. Not case-sensitive."], fields: [p1_1, p2_1], items: [this.it("Back", close)] };
          }
          case "forgotname":
            return {
              title: "Forgot your name?",
              say: "Happens to everyone.",
              body: ["Type the email you signed up with. If it is on", "an account, we will email you the name."],
              fields: [this.fld("Email", 30, false, "", function(v) {
                var e = trim(v);
                if (e.indexOf("@") > 0)
                  _this.rt.mail.sendAliasReminder(e);
                _this.openPanel("namesent", e);
              })],
              items: [this.it("I didn't use an email", this.go("contact")), this.it("Back", close)]
            };
          case "namesent":
            return {
              title: "Check your email",
              say: "Sent, if it is ours.",
              body: ["If " + String(ctx || "") + " is on an account,", "its name is on the way. Then come back and", "sign in with it."],
              items: [this.it("Back to sign in", close), this.it("Message the sysop", this.go("contact"))]
            };
          case "contact": {
            var c = ctx || {};
            var n_1 = this.fld("Your name", 24, false, c.name || (a ? a.alias : "") || this.lastName || "");
            var e_1 = this.fld("Email for the reply", 30, false, c.email || (a ? a.email : "") || "");
            var m_1 = this.fld("Message", 160, false, c.msg || "");
            m_1.multi = true;
            return {
              title: "Message the sysop, " + H,
              say: "I will pass it along to " + H + ".",
              body: ["No account needed. " + H + " reads these and", "replies by email."],
              fields: [n_1, e_1, m_1],
              items: [this.it("Send", function(p) {
                if (!trim(m_1.value)) {
                  p.note = "Write a message first.";
                  p.focus = 2;
                  _this.emit("invalid");
                  return;
                }
                if (e_1.value.indexOf("@") < 1 && !p.warned) {
                  p.note = "Without an email the sysop can't reply. Send again to send anyway.";
                  p.warned = true;
                  _this.emit("invalid");
                  return;
                }
                _this.sendSysopMessage(trim(n_1.value), trim(e_1.value), trim(m_1.value), p);
              }), this.it("Cancel", close)]
            };
          }
          case "sent": {
            var email = String(ctx || "");
            return {
              title: "Message sent",
              say: "Delivered.",
              body: ["It's in the sysop's mailbox.", email ? "The reply will go to " + email + "." : "Call back later to check for an answer."],
              items: [this.it("Back to sign in", function() {
                _this.backToName();
                _this.closePanel();
              }), this.it("Hang up", this.go("bye"))]
            };
          }
          case "about":
            return {
              title: "What is this place?",
              say: "Welcome in.",
              body: [
                b.name + " is a bulletin board: message boards,",
                "chat, games and files, all in this terminal.",
                "",
                "Joining is free and takes a couple of minutes.",
                "You pick a name and a password. An email is",
                "optional, but it is how you reset a lost password.",
                "",
                "Web     " + b.webUrl,
                "SSH     ssh -p " + b.sshPort + " " + b.host,
                "Telnet  " + b.host + ", port " + b.telnetPort,
                "Sysop   " + H
              ],
              items: [this.it("Join now", function() {
                return _this.startSignup();
              }), this.it("I already have an account", close)]
            };
          case "bye":
            return {
              title: "Hang up?",
              say: "Leaving already?",
              body: ["You can call back any time."],
              items: [this.it("No, go back", close), this.it("Yes, hang up", function() {
                return _this.finish("hangup");
              })]
            };
          default:
            return { title: id, say: "", body: [], items: [this.it("Back", close)] };
        }
      };
      LoginCore2.prototype.sendCode = function() {
        var a = this.acct;
        var code = "";
        for (var i = 0; i < 6; i++)
          code += String(Math.floor(this.rt.rng.next() * 10));
        this.rt.store.setReset(a.alias, { codeHash: this.rt.hasher.hash(a.alias.toLowerCase() + ":" + code), expires: this.now() + this.opts.resetMinutes * 6e4, tries: 0 });
        if (!this.rt.mail.sendResetCode(a, code, this.opts.resetMinutes)) {
          this.openPanel("contact", { name: a.alias, msg: "The reset email could not be sent. " });
          return;
        }
        this.emit("sent");
        this.openPanel("code");
      };
      LoginCore2.prototype.checkCode = function(v, p) {
        var a = this.acct;
        var st = this.rt.store.reset(a.alias);
        var f = p.fields[0];
        f.value = "";
        if (!st || st.expires < this.now()) {
          p.note = "That code has expired. Send a new one.";
          this.emit("invalid");
          this.dirty = true;
          return;
        }
        if (st.tries >= 5) {
          p.note = "Too many wrong codes. Send a new one.";
          this.emit("invalid");
          this.dirty = true;
          return;
        }
        if (this.rt.hasher.hash(a.alias.toLowerCase() + ":" + v) !== st.codeHash) {
          st.tries++;
          this.rt.store.setReset(a.alias, st);
          p.note = "That code doesn't match. Use the newest email.";
          this.emit("invalid");
          this.dirty = true;
          return;
        }
        this.emit("accepted");
        this.openPanel("newpass");
      };
      LoginCore2.prototype.sendSysopMessage = function(name, email, text, p) {
        var st = this.ipState();
        var hourAgo = this.now() - 36e5;
        var recent = (st.sysopMessages || []).filter(function(t) {
          return t > hourAgo;
        });
        if (recent.length >= this.opts.sysopMessagesPerHour) {
          p.note = "You have sent a few already. Give the sysop time to answer.";
          this.emit("invalid");
          this.dirty = true;
          return;
        }
        if (!this.rt.mail.sendSysopMessage(name, email, text)) {
          p.note = "Could not deliver that. Try again in a moment.";
          this.emit("invalid");
          this.dirty = true;
          return;
        }
        recent.push(this.now());
        st.sysopMessages = recent;
        this.saveIp(st);
        this.emit("sent");
        this.openPanel("sent", email.indexOf("@") > 0 ? email : "");
      };
      LoginCore2.prototype.input = function(key) {
        this.lastKeyAt = this.now();
        if (this.mode === "success" || this.mode === "handoff")
          return;
        if (this.panel)
          this.panelKey(key);
        else
          this.homeKey(key);
      };
      LoginCore2.prototype.clickBar = function(i) {
        if (this.panel || this.mode === "success" || this.mode === "handoff")
          return;
        this.lastKeyAt = this.now();
        this.sel = i;
        var item = this.bar()[i];
        if (item && item.act)
          item.act();
        this.dirty = true;
      };
      LoginCore2.prototype.clickPanel = function(i) {
        var p = this.panel;
        if (!p)
          return;
        this.lastKeyAt = this.now();
        p.focus = i;
        if (i >= p.fields.length) {
          var item = p.items[i - p.fields.length];
          if (item)
            item.act(p);
        }
        this.dirty = true;
      };
      LoginCore2.prototype.panelKey = function(k) {
        var p = this.panel, nf = p.fields.length, n = nf + p.items.length;
        if (k === "Escape") {
          this.closePanel();
          return;
        }
        if (k === "ArrowUp") {
          p.focus = (p.focus + n - 1) % n;
          this.dirty = true;
          return;
        }
        if (k === "ArrowDown" || k === "Tab") {
          p.focus = (p.focus + 1) % n;
          this.dirty = true;
          return;
        }
        if (p.focus < nf) {
          var f = p.fields[p.focus];
          if (k === "Enter") {
            if (f.submit)
              f.submit(f.value, p);
            else
              p.focus++;
            this.dirty = true;
            return;
          }
          if (k === "Backspace") {
            if (f.value) {
              f.value = f.value.slice(0, -1);
              this.emit("back");
            }
            return;
          }
          if (k.length === 1 && k >= " " && f.value.length < f.max) {
            f.value += k;
            p.note = "";
            this.emit("key");
          }
          return;
        }
        if (k === "Enter") {
          var item = p.items[p.focus - nf];
          if (item)
            item.act(p);
          this.dirty = true;
        }
      };
      LoginCore2.prototype.homeKey = function(k) {
        var n = this.bar().length;
        if (k === "ArrowRight" || k === "Tab") {
          this.sel = (this.sel + 1) % n;
          this.dirty = true;
          return;
        }
        if (k === "ArrowLeft") {
          this.sel = (this.sel + n - 1) % n;
          this.dirty = true;
          return;
        }
        if (k === "Escape") {
          if (this.mode === "password")
            this.backToName();
          else {
            this.sel = 0;
            this.field = "";
            this.dirty = true;
          }
          return;
        }
        if (k === "Enter") {
          if (this.sel) {
            var item = this.bar()[this.sel];
            if (item && item.act)
              item.act();
            return;
          }
          if (this.mode === "password")
            this.submitPass();
          else
            this.submitName();
          return;
        }
        if (k === "Backspace") {
          this.sel = 0;
          if (this.field) {
            this.field = this.field.slice(0, -1);
            this.emit("back");
          }
          return;
        }
        if (k.length === 1 && k >= " " && this.field.length < 30) {
          this.sel = 0;
          this.field += k;
          this.emit("key");
        }
      };
      LoginCore2.prototype.fieldText = function() {
        if (this.mode !== "password")
          return this.field;
        var s = "";
        for (var i = 0; i < this.field.length; i++)
          s += "*";
        return s;
      };
      LoginCore2.prototype.userName = function() {
        return this.acct ? this.acct.alias : "";
      };
      LoginCore2.prototype.secondsSince = function(t) {
        return (this.now() - t) / 1e3;
      };
      LoginCore2.prototype.evAge = function() {
        return this.secondsSince(this.evAt);
      };
      LoginCore2.prototype.modeAge = function() {
        return this.secondsSince(this.modeAt);
      };
      LoginCore2.findItem = function(p, label) {
        return find(p.items, function(i) {
          return i.label === label;
        });
      };
      return LoginCore2;
    })()
  );

  // build/config.js
  function defaultConfig() {
    return {
      core: __assign({}, DEFAULT_CORE_OPTIONS),
      debug: false,
      inputPollMs: 50,
      artTimeoutS: 0,
      successHoldMs: 2600,
      view: null,
      weights: {},
      tier: null,
      color: null,
      sound: true,
      depth3d: true,
      host: "",
      webUrl: "",
      inactiveHangup: 30,
      linkProbeIntervalS: 10
    };
  }
  function parseIni(raw) {
    var out = {};
    var lines = raw.split(/\r?\n/);
    var current = null;
    for (var i = 0; i < lines.length; i++) {
      var line = trim(lines[i]);
      if (!line || line.charAt(0) === ";" || line.charAt(0) === "#")
        continue;
      var m = /^\[(.+?)\]$/.exec(line);
      if (m) {
        current = m[1];
        if (!out[current])
          out[current] = {};
        continue;
      }
      if (!current)
        continue;
      var eq = line.indexOf("=");
      if (eq < 0)
        continue;
      var k = trim(line.substr(0, eq)), v = trim(line.substr(eq + 1));
      out[current][k] = v;
    }
    return out;
  }
  function bool(v, d) {
    if (v === void 0)
      return d;
    return /^(true|yes|on|1)$/i.test(v);
  }
  function num(v, d) {
    if (v === void 0)
      return d;
    var n = parseFloat(v);
    return isNaN(n) ? d : n;
  }
  function configFromIni(raw) {
    var cfg = defaultConfig();
    var ini = parseIni(raw);
    var s = ini["future_login"] || {};
    cfg.core.maxTries = num(s["max_attempts"], cfg.core.maxTries);
    cfg.core.allowGuest = bool(s["allow_guest"], cfg.core.allowGuest);
    cfg.core.nudgeSeconds = num(s["nudge_seconds"], cfg.core.nudgeSeconds);
    cfg.core.resetMinutes = num(s["reset_code_minutes"], cfg.core.resetMinutes);
    cfg.core.maxMissesPerIp = num(s["max_misses_per_ip"], cfg.core.maxMissesPerIp);
    cfg.core.sysopMessagesPerHour = num(s["sysop_messages_per_hour"], cfg.core.sysopMessagesPerHour);
    cfg.core.sysopHandle = s["sysop_handle"] || "";
    cfg.core.sysopSecret = s["sysop_secret"] || "";
    cfg.debug = bool(s["debug"], false);
    cfg.inputPollMs = num(s["input_poll_ms"], 50);
    cfg.artTimeoutS = num(s["art_timeout"], 0);
    cfg.successHoldMs = num(s["success_hold_ms"], cfg.successHoldMs);
    var view = s["view"];
    cfg.view = view && view !== "random" ? view : null;
    for (var k in s)
      if (Object.prototype.hasOwnProperty.call(s, k) && k.indexOf("weight.") === 0)
        cfg.weights[k.substr(7)] = num(s[k], 1);
    var tier = s["link_tier"];
    cfg.tier = tier === "full" || tier === "lite" || tier === "static" ? tier : null;
    var color = s["color"];
    cfg.color = color === "true" || color === "256" || color === "16" ? color : null;
    cfg.sound = bool(s["sound"], true) && s["sound"] !== "off";
    cfg.depth3d = bool(s["depth3d"], true) && s["depth3d"] !== "off";
    cfg.host = s["host"] || "";
    cfg.webUrl = s["web_url"] || "";
    cfg.inactiveHangup = num(s["inactive_hangup"], 30);
    cfg.linkProbeIntervalS = num(s["link_probe_interval"], 10);
    return cfg;
  }

  // build/runtime/sbbs.js
  var U_NETMAIL = 7;
  var USER_DELETED = 1 << 0;
  var USER_INACTIVE = 1 << 6;
  var NET_INTERNET = 5;
  var K_NOECHO = 1 << 17;
  var K_NOSPIN = 1 << 21;
  var USER_ANSI = 1 << 1;
  var USER_UTF8 = 1 << 29;
  var USER_MOUSE = 1 << 31;
  var NODE_INUSE = 3;
  var PASSWORD_PROMPT = "nchPassword: w";
  var KEYMAP = {
    "\r": "Enter",
    "\n": "ArrowDown",
    "\b": "Backspace",
    "\x7F": "Delete",
    "\x1B": "Escape",
    "	": "Tab",
    "": "ArrowUp",
    "": "ArrowLeft",
    "": "ArrowRight",
    "": "Home",
    "": "End"
  };
  var SbbsTerminal = (
    /** @class */
    (function() {
      function SbbsTerminal2() {
      }
      SbbsTerminal2.prototype.write = function(s) {
        console.write(s);
      };
      SbbsTerminal2.prototype.readKey = function(timeoutMs) {
        var k = console.inkey(K_NOECHO | K_NOSPIN, timeoutMs);
        if (!k)
          return "";
        if (k === "|") {
          var tok = "|";
          for (var i = 0; i < 6; i++) {
            var c = console.inkey(K_NOECHO | K_NOSPIN, 20);
            if (!c)
              break;
            tok += c;
            if (c === "|")
              break;
          }
          if (/^\|m\d+\|$/.test(tok))
            return tok;
          if (tok.length > 1)
            console.ungetstr(tok.substr(1));
          return "|";
        }
        var m = KEYMAP[k];
        if (m)
          return m;
        if (k.length === 1 && k.charCodeAt(0) < 32)
          return "";
        return k;
      };
      SbbsTerminal2.prototype.readByte = function(timeoutMs) {
        try {
          var v = console.getbyte(timeoutMs);
          return v === null || v === void 0 ? -1 : v;
        } catch (e) {
          return -1;
        }
      };
      SbbsTerminal2.prototype.unget = function(s) {
        try {
          console.ungetstr(s);
        } catch (e) {
        }
      };
      SbbsTerminal2.prototype.rows = function() {
        return console.screen_rows;
      };
      SbbsTerminal2.prototype.cols = function() {
        return console.screen_columns;
      };
      SbbsTerminal2.prototype.ansi = function() {
        return (console.autoterm & USER_ANSI) !== 0;
      };
      SbbsTerminal2.prototype.utf8 = function() {
        return (console.autoterm & USER_UTF8) !== 0;
      };
      SbbsTerminal2.prototype.ctermVersion = function() {
        return console.cterm_version || 0;
      };
      SbbsTerminal2.prototype.terminalName = function() {
        return console.terminal || "";
      };
      SbbsTerminal2.prototype.mouseOn = function() {
        if (this.ansi()) {
          try {
            console.autoterm |= USER_MOUSE;
          } catch (e) {
          }
        }
      };
      SbbsTerminal2.prototype.mouseOff = function() {
        try {
          console.clear_hotspots();
        } catch (e) {
        }
        try {
          console.mouse_mode = 0;
        } catch (e) {
        }
      };
      SbbsTerminal2.prototype.addHotspot = function(cmd, x0, x1, y) {
        try {
          console.add_hotspot(cmd, false, x0, x1, y);
        } catch (e) {
        }
      };
      SbbsTerminal2.prototype.clearHotspots = function() {
        try {
          console.clear_hotspots();
        } catch (e) {
        }
      };
      SbbsTerminal2.prototype.online = function() {
        return !!bbs.online;
      };
      return SbbsTerminal2;
    })()
  );
  function info(u) {
    return { number: u.number, alias: u.alias, email: u.netmail || "", disabled: (u.settings & (USER_DELETED | USER_INACTIVE)) !== 0, isSysop: u.is_sysop };
  }
  var SbbsAccounts = (
    /** @class */
    (function() {
      function SbbsAccounts2() {
        this.aliasCache = null;
        try {
          this.policy = load({}, "/sbbs/mods/load/user_policy.js");
        } catch (e) {
          this.policy = null;
        }
      }
      SbbsAccounts2.prototype.findByAlias = function(name) {
        var n = system.matchuser(name);
        if (!n)
          return null;
        return info(new User(n));
      };
      SbbsAccounts2.prototype.findByEmail = function(email) {
        var n = system.matchuserdata(U_NETMAIL, email, 1);
        if (!n)
          return null;
        return info(new User(n));
      };
      SbbsAccounts2.prototype.aliases = function() {
        if (this.aliasCache)
          return this.aliasCache;
        var out = [];
        var total = system.stats.total_users;
        for (var i = 1; i <= total && i < 2e4; i++) {
          try {
            var name = system.username(i);
            if (!name)
              continue;
            var u = new User(i);
            if (u.settings & (USER_DELETED | USER_INACTIVE))
              continue;
            out.push(u.alias);
          } catch (e) {
          }
        }
        this.aliasCache = out;
        return out;
      };
      SbbsAccounts2.prototype.checkPassword = function(acct, pw) {
        var u = new User(acct.number);
        return !!pw && pw.toUpperCase() === u.security.password;
      };
      SbbsAccounts2.prototype.login = function(acct, pw) {
        return bbs.login(acct.alias, PASSWORD_PROMPT, pw.toUpperCase());
      };
      SbbsAccounts2.prototype.passwordProblem = function(acct, pw) {
        var u = new User(acct.number);
        if (this.policy && typeof this.policy.passwordProblem === "function") {
          try {
            return this.policy.passwordProblem(pw.toUpperCase(), { alias: u.alias, name: u.name, handle: u.handle });
          } catch (e) {
          }
        }
        return pw.length < 4 ? "Use at least 4 characters." : null;
      };
      SbbsAccounts2.prototype.setPassword = function(acct, pw) {
        try {
          var u = new User(acct.number);
          u.security.password = pw.toUpperCase();
          u.security.password_date = time();
          return true;
        } catch (e) {
          return false;
        }
      };
      SbbsAccounts2.prototype.guestExists = function() {
        return !!system.matchuser("guest");
      };
      SbbsAccounts2.prototype.loginGuest = function() {
        try {
          return bbs.login("guest", PASSWORD_PROMPT);
        } catch (e) {
          return false;
        }
      };
      return SbbsAccounts2;
    })()
  );
  var SbbsMail = (
    /** @class */
    (function() {
      function SbbsMail2(client2) {
        this.client = client2;
      }
      SbbsMail2.prototype.send = function(hdr, body) {
        var mb = new MsgBase("mail");
        if (!mb.open())
          return false;
        var ok = mb.save_msg(hdr, body);
        if (!ok)
          log(LOG_WARNING, "future-login mail failed: " + mb.error);
        mb.close();
        return ok;
      };
      SbbsMail2.prototype.sendResetCode = function(acct, code, minutes) {
        var body = "Your " + system.name + " password reset code is:\r\n\r\n    " + code + "\r\n\r\nIt works for " + minutes + " minutes. Type it at the login screen, then choose a new password.\r\n\r\nIf you did not ask for this, ignore this message; your password has not changed.\r\nRequested from " + this.client.ip + " via " + this.client.protocol + " on " + system.timestr() + "\r\n";
        return this.send({ to: acct.alias, to_net_addr: acct.email, to_net_type: NET_INTERNET, from: system.operator, from_ext: "1", subject: system.name + " password reset code" }, body);
      };
      SbbsMail2.prototype.sendAliasReminder = function(email) {
        var n = system.matchuserdata(U_NETMAIL, email, 1);
        if (!n)
          return true;
        var u = new User(n);
        if (u.settings & (USER_DELETED | USER_INACTIVE))
          return true;
        var body = "The " + system.name + " account with this email is:\r\n\r\n    " + u.alias + '\r\n\r\nSign in with that name. Forgot the password too? Pick "Can\'t get in" at the login screen.\r\n';
        return this.send({ to: u.alias, to_net_addr: email, to_net_type: NET_INTERNET, from: system.operator, from_ext: "1", subject: system.name + " account name" }, body);
      };
      SbbsMail2.prototype.sendSysopMessage = function(name, replyTo, text) {
        var body = text + "\r\n\r\n--\r\nSent from the login screen by " + (name || "a caller") + (replyTo ? " <" + replyTo + ">" : " (no email given)") + "\r\nFrom " + this.client.host + " [" + this.client.ip + "] via " + this.client.protocol + " on " + system.timestr() + "\r\n";
        var hdr = { to: system.operator, to_ext: "1", from: name || "caller", subject: "Login screen message from " + (name || "a caller") };
        if (replyTo && replyTo.indexOf("@") > 0) {
          hdr.replyto = name || replyTo;
          hdr.replyto_net_addr = replyTo;
          hdr.replyto_net_type = NET_INTERNET;
        }
        return this.send(hdr, body);
      };
      return SbbsMail2;
    })()
  );
  var SbbsLink = (
    /** @class */
    (function() {
      function SbbsLink2() {
        this.lib = null;
        try {
          this.lib = load({}, "/sbbs/mods/load/linkspeed.js");
        } catch (e) {
          log(LOG_WARNING, "future-login linkspeed unavailable: " + e);
        }
      }
      SbbsLink2.prototype.tier = function() {
        try {
          var t = this.lib ? this.lib.tier() : "full";
          return t === "lite" || t === "static" ? t : "full";
        } catch (e) {
          return "full";
        }
      };
      SbbsLink2.prototype.reading = function() {
        try {
          return this.lib ? this.lib.reading() : null;
        } catch (e) {
          return null;
        }
      };
      return SbbsLink2;
    })()
  );
  var STORE_DAYS = 7;
  var SbbsStore = (
    /** @class */
    (function() {
      function SbbsStore2() {
        this.data = { ips: {}, resets: {} };
        var dir = system.data_dir + "future-login/";
        try {
          if (!file_exists(dir))
            mkdir(dir);
        } catch (e) {
        }
        this.path = dir + "state.json";
        try {
          var f = new File(this.path);
          if (f.open("r")) {
            var raw = f.read(f.length);
            f.close();
            var parsed = JSON.parse(raw);
            if (parsed && parsed.ips)
              this.data = parsed;
          }
        } catch (e) {
          this.data = { ips: {}, resets: {} };
        }
        this.prune();
      }
      SbbsStore2.prototype.prune = function() {
        var cutoff = Date.now() - STORE_DAYS * 864e5;
        for (var ip in this.data.ips)
          if (Object.prototype.hasOwnProperty.call(this.data.ips, ip)) {
            var st = this.data.ips[ip];
            if ((st.updated || 0) < cutoff)
              delete this.data.ips[ip];
          }
        for (var a in this.data.resets)
          if (Object.prototype.hasOwnProperty.call(this.data.resets, a)) {
            var r = this.data.resets[a];
            if (r.expires < Date.now())
              delete this.data.resets[a];
          }
      };
      SbbsStore2.prototype.save = function() {
        try {
          var f = new File(this.path);
          if (f.open("w")) {
            f.write(JSON.stringify(this.data));
            f.close();
          }
        } catch (e) {
          log(LOG_WARNING, "future-login store save failed: " + e);
        }
      };
      SbbsStore2.prototype.ip = function(ip) {
        return __assign({}, this.data.ips[ip] || {});
      };
      SbbsStore2.prototype.setIp = function(ip, st) {
        st.updated = Date.now();
        this.data.ips[ip] = st;
        this.save();
      };
      SbbsStore2.prototype.reset = function(alias) {
        var r = this.data.resets[alias.toLowerCase()];
        return r ? __assign({}, r) : null;
      };
      SbbsStore2.prototype.setReset = function(alias, st) {
        if (st)
          this.data.resets[alias.toLowerCase()] = st;
        else
          delete this.data.resets[alias.toLowerCase()];
        this.save();
      };
      return SbbsStore2;
    })()
  );
  var SbbsClock = (
    /** @class */
    (function() {
      function SbbsClock2() {
      }
      SbbsClock2.prototype.now = function() {
        return Date.now();
      };
      SbbsClock2.prototype.sleep = function(ms) {
        mswait(ms);
      };
      return SbbsClock2;
    })()
  );
  var SbbsRng = (
    /** @class */
    (function() {
      function SbbsRng2() {
      }
      SbbsRng2.prototype.next = function() {
        return Math.random();
      };
      return SbbsRng2;
    })()
  );
  var SbbsLogger = (
    /** @class */
    (function() {
      function SbbsLogger2(verbose) {
        this.verbose = verbose;
      }
      SbbsLogger2.prototype.debug = function(m) {
        if (this.verbose)
          log(LOG_DEBUG, "future-login " + m);
      };
      SbbsLogger2.prototype.info = function(m) {
        log(LOG_INFO, "future-login " + m);
      };
      SbbsLogger2.prototype.warn = function(m) {
        log(LOG_WARNING, "future-login " + m);
      };
      SbbsLogger2.prototype.error = function(m) {
        log(LOG_ERR, "future-login " + m);
      };
      return SbbsLogger2;
    })()
  );
  function readPorts() {
    var out = { ssh: 22, telnet: 23 };
    try {
      var f = new File(system.ctrl_dir + "sbbs.ini");
      if (f.open("r")) {
        var ini = parseIni(f.read(f.length));
        f.close();
        var bbsSec = ini["BBS"] || {};
        var ssh = parseInt(bbsSec["SSHPort"] || "", 10), telnet = parseInt(bbsSec["TelnetPort"] || "", 10);
        if (!isNaN(ssh))
          out.ssh = ssh;
        if (!isNaN(telnet))
          out.telnet = telnet;
      }
    } catch (e) {
    }
    return out;
  }
  var SbbsBoard = (
    /** @class */
    (function() {
      function SbbsBoard2(host, webUrl) {
        var ports = readPorts();
        this.name = system.name;
        this.sysopName = system.operator;
        this.host = host || system.inetaddr || "localhost";
        this.sshPort = ports.ssh;
        this.telnetPort = ports.telnet;
        this.webUrl = webUrl || "https://" + this.host;
        this.nodeNum = bbs.node_num;
        this.nodeCount = system.node_list.length;
      }
      SbbsBoard2.prototype.onlineNames = function() {
        var out = [];
        try {
          var list = system.node_list;
          for (var i = 0; i < list.length; i++) {
            var n = list[i];
            if (n.status === NODE_INUSE && n.useron) {
              var name = system.username(n.useron);
              if (name)
                out.push(name);
            }
          }
        } catch (e) {
        }
        return out;
      };
      SbbsBoard2.prototype.newMessageCount = function() {
        return 0;
      };
      SbbsBoard2.prototype.topCallers = function() {
        try {
          var f = new File(system.data_dir + "points/leaderboard.json");
          if (f.open("r")) {
            var raw = f.read(f.length);
            f.close();
            var parsed = JSON.parse(raw);
            if (parsed && parsed.length)
              return parsed.slice(0, 10);
          }
        } catch (e) {
        }
        return [];
      };
      SbbsBoard2.prototype.doorNames = function() {
        return [];
      };
      return SbbsBoard2;
    })()
  );
  var SbbsHasher = (
    /** @class */
    (function() {
      function SbbsHasher2() {
      }
      SbbsHasher2.prototype.hash = function(s) {
        return md5_calc(s, true);
      };
      return SbbsHasher2;
    })()
  );
  var SbbsArt = (
    /** @class */
    (function() {
      function SbbsArt2(dir) {
        this.dir = dir;
      }
      SbbsArt2.prototype.list = function() {
        var patterns = ["*.ans", "*.asc", "*.txt", "*.bin"];
        var out = [];
        for (var i = 0; i < patterns.length; i++) {
          try {
            out = out.concat(directory(this.dir + patterns[i]));
          } catch (e) {
          }
        }
        return out;
      };
      SbbsArt2.prototype.read = function(path) {
        try {
          var f = new File(path);
          if (!f.open("rb"))
            return null;
          var d = f.read(f.length);
          f.close();
          return d && d.length ? d : null;
        } catch (e) {
          return null;
        }
      };
      return SbbsArt2;
    })()
  );
  function createSbbsRuntime(opts) {
    var clientInfo = { ip: client.ip_address, host: client.host_name, protocol: client.protocol, port: client.port };
    return {
      term: new SbbsTerminal(),
      accounts: new SbbsAccounts(),
      mail: new SbbsMail(clientInfo),
      link: new SbbsLink(),
      store: new SbbsStore(),
      clock: new SbbsClock(),
      rng: new SbbsRng(),
      log: new SbbsLogger(opts.debug),
      board: new SbbsBoard(trim(opts.host), trim(opts.webUrl)),
      client: clientInfo,
      hasher: new SbbsHasher(),
      art: new SbbsArt(opts.artDir || system.text_dir + "futureland/")
    };
  }

  // build/render/grid.js
  var BOX_SINGLE = "\u250C\u2510\u2514\u2518\u2500\u2502";
  var BOX_DOUBLE = "\u2554\u2557\u255A\u255D\u2550\u2551";
  var Grid = (
    /** @class */
    (function() {
      function Grid2(cols, rows) {
        this.curLayer = 0;
        this.curAmbient = false;
        this.cols = cols;
        this.rows = rows;
        var n = cols * rows;
        this.ch = new Array(n);
        this.fg = new Array(n);
        this.bg = new Array(n);
        this.layer = new Array(n);
        this.amb = new Array(n);
        this.clear(0);
      }
      Grid2.prototype.clear = function(bg) {
        var n = this.cols * this.rows;
        for (var i = 0; i < n; i++) {
          this.ch[i] = " ";
          this.fg[i] = 7;
          this.bg[i] = bg;
          this.layer[i] = this.curLayer;
          this.amb[i] = 0;
        }
      };
      Grid2.prototype.inside = function(x, y) {
        return x >= 0 && y >= 0 && x < this.cols && y < this.rows;
      };
      Grid2.prototype.put = function(x, y, ch, fg, bg) {
        x = Math.round(x);
        y = Math.round(y);
        if (x < 0 || y < 0 || x >= this.cols || y >= this.rows)
          return;
        var i = y * this.cols + x;
        this.ch[i] = ch;
        if (fg !== void 0 && fg !== null)
          this.fg[i] = fg;
        if (bg !== void 0 && bg !== null)
          this.bg[i] = bg;
        this.layer[i] = this.curLayer;
        this.amb[i] = this.curAmbient ? 1 : 0;
      };
      Grid2.prototype.text = function(x, y, s, fg, bg) {
        for (var k = 0; k < s.length; k++)
          this.put(x + k, y, s.charAt(k), fg, bg);
      };
      Grid2.prototype.center = function(y, s, fg, bg) {
        this.text(Math.floor((this.cols - s.length) / 2), y, s, fg, bg);
      };
      Grid2.prototype.fill = function(x, y, w, h, ch, fg, bg) {
        for (var j = 0; j < h; j++)
          for (var i = 0; i < w; i++)
            this.put(x + i, y + j, ch, fg, bg);
      };
      Grid2.prototype.box = function(x, y, w, h, fg, bg, dbl) {
        var k = dbl ? BOX_DOUBLE : BOX_SINGLE;
        for (var i = 1; i < w - 1; i++) {
          this.put(x + i, y, k.charAt(4), fg, bg);
          this.put(x + i, y + h - 1, k.charAt(4), fg, bg);
        }
        for (var j = 1; j < h - 1; j++) {
          this.put(x, y + j, k.charAt(5), fg, bg);
          this.put(x + w - 1, y + j, k.charAt(5), fg, bg);
        }
        this.put(x, y, k.charAt(0), fg, bg);
        this.put(x + w - 1, y, k.charAt(1), fg, bg);
        this.put(x, y + h - 1, k.charAt(2), fg, bg);
        this.put(x + w - 1, y + h - 1, k.charAt(3), fg, bg);
      };
      Grid2.prototype.cell = function(x, y) {
        var i = y * this.cols + x;
        return { ch: this.ch[i], fg: this.fg[i], bg: this.bg[i], layer: this.layer[i] };
      };
      Grid2.prototype.copyFrom = function(o) {
        if (o.cols !== this.cols || o.rows !== this.rows) {
          this.cols = o.cols;
          this.rows = o.rows;
        }
        this.ch = o.ch.slice();
        this.fg = o.fg.slice();
        this.bg = o.bg.slice();
        this.layer = o.layer.slice();
        this.amb = o.amb.slice();
      };
      Grid2.prototype.blit = function(src, ox, oy) {
        for (var y = 0; y < src.rows; y++)
          for (var x = 0; x < src.cols; x++) {
            var i = y * src.cols + x;
            var b = src.bg[i];
            if (b < 0)
              continue;
            this.put(ox + x, oy + y, src.ch[i], src.fg[i], b);
          }
      };
      return Grid2;
    })()
  );

  // build/render/palette.js
  var RGB = 16777216;
  function isRgb(v) {
    return (v & RGB) !== 0;
  }
  var PAL16 = [
    [0, 0, 0],
    [0, 0, 170],
    [0, 170, 0],
    [0, 170, 170],
    [170, 0, 0],
    [170, 0, 170],
    [170, 85, 0],
    [170, 170, 170],
    [85, 85, 85],
    [85, 85, 255],
    [85, 255, 85],
    [85, 255, 255],
    [255, 85, 85],
    [255, 85, 255],
    [255, 255, 85],
    [255, 255, 255]
  ];
  var CGA_TO_ANSI = [0, 4, 2, 6, 1, 5, 3, 7];
  function toRGB(v) {
    if (isRgb(v))
      return [v >> 16 & 255, v >> 8 & 255, v & 255];
    return PAL16[v & 15];
  }
  function dist2(a, b) {
    var dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2];
    return dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11;
  }
  function nearest16(c, n) {
    var best = 0, bd = 1e12;
    for (var i = 0; i < n; i++) {
      var d = dist2(c, PAL16[i]);
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    return best;
  }
  var CUBE = [0, 95, 135, 175, 215, 255];
  function cubeLevel(v) {
    var b = 0, bd = 999;
    for (var i = 0; i < 6; i++) {
      var d = Math.abs(CUBE[i] - v);
      if (d < bd) {
        bd = d;
        b = i;
      }
    }
    return b;
  }
  function nearest256(c) {
    var lr = cubeLevel(c[0]), lg = cubeLevel(c[1]), lb = cubeLevel(c[2]);
    var cube = [CUBE[lr], CUBE[lg], CUBE[lb]];
    var avg = (c[0] + c[1] + c[2]) / 3;
    var gi = Math.round((avg - 8) / 10);
    gi = gi < 0 ? 0 : gi > 23 ? 23 : gi;
    var g = 8 + gi * 10;
    if (dist2([g, g, g], c) < dist2(cube, c))
      return 232 + gi;
    return 16 + 36 * lr + 6 * lg + lb;
  }
  var qCache = {};
  function quantize(v, depth, isBg) {
    if (!isRgb(v))
      return isBg ? v & 7 : v & 15;
    if (depth === "true")
      return v;
    var key = depth + (isBg ? "b" : "f") + v;
    var hit = qCache[key];
    if (hit !== void 0)
      return hit;
    var c = toRGB(v);
    var out = depth === "256" ? nearest256(c) : nearest16(c, isBg ? 8 : 16);
    qCache[key] = out;
    return out;
  }

  // build/render/writer.js
  var Writer = (
    /** @class */
    (function() {
      function Writer2(sink) {
        this.sink = sink;
        this.depth = "16";
        this.budget = 0;
        this.layersEnabled = false;
        this.prev = null;
        this.curFg = -1;
        this.curBg = -1;
        this.curLayer = 0;
        this.cx = -1;
        this.cy = -1;
        this.cursorShown = true;
        this.lastBytes = 0;
        this.deferred = 0;
      }
      Writer2.prototype.invalidate = function() {
        this.prev = null;
        this.curFg = -1;
        this.curBg = -1;
        this.curLayer = 0;
        this.cx = -1;
        this.cy = -1;
      };
      Writer2.prototype.reset = function() {
        this.sink.write("\x1B[0m\x1B[2J\x1B[H");
        this.invalidate();
        this.cursorShown = true;
      };
      Writer2.prototype.sgr = function(fg, bg) {
        var d = this.depth;
        var f = quantize(fg, d, false), b = quantize(bg, d, true);
        var s = "\x1B[0";
        if (d === "true" && isRgb(f)) {
          var c = toRGB(f);
          s += ";38;2;" + c[0] + ";" + c[1] + ";" + c[2];
        } else if (d === "256" && f > 15)
          s += ";38;5;" + f;
        else {
          if (f >= 8)
            s += ";1";
          s += ";3" + CGA_TO_ANSI[f & 7];
        }
        if (d === "true" && isRgb(b)) {
          var c = toRGB(b);
          s += ";48;2;" + c[0] + ";" + c[1] + ";" + c[2];
        } else if (d === "256" && b > 15)
          s += ";48;5;" + b;
        else
          s += ";4" + CGA_TO_ANSI[b & 7];
        return s + "m";
      };
      Writer2.prototype.same = function(a, b, isBg) {
        return a === b || quantize(a, this.depth, isBg) === quantize(b, this.depth, isBg);
      };
      Writer2.prototype.flush = function(g, cursor) {
        var out = "";
        var bytes = 0;
        var deferred = 0;
        var full = !this.prev || this.prev.cols !== g.cols || this.prev.rows !== g.rows;
        if (full) {
          this.prev = new Grid(g.cols, g.rows);
          this.prev.clear(-1);
          this.cx = -1;
          this.cy = -1;
        }
        var prev = this.prev;
        var budget = this.budget;
        if (this.cursorShown) {
          out += "\x1B[?25l";
          this.cursorShown = false;
        }
        for (var y = 0; y < g.rows; y++) {
          for (var x = 0; x < g.cols; x++) {
            if (y === g.rows - 1 && x === g.cols - 1)
              continue;
            var i = y * g.cols + x;
            var ch = g.ch[i], fg = g.fg[i], bg = g.bg[i], layer = this.layersEnabled ? g.layer[i] : 0;
            if (prev.ch[i] === ch && this.same(prev.fg[i], fg, false) && this.same(prev.bg[i], bg, true) && prev.layer[i] === layer) {
              continue;
            }
            if (ch === " " && prev.ch[i] === " " && this.same(prev.bg[i], bg, true) && prev.layer[i] === layer) {
              prev.fg[i] = fg;
              continue;
            }
            if (budget && bytes + out.length > budget && g.amb[i]) {
              deferred++;
              continue;
            }
            var s = "";
            if (this.cx !== x || this.cy !== y)
              s += "\x1B[" + (y + 1) + ";" + (x + 1) + "H";
            if (layer !== this.curLayer) {
              s += "\x1B[=" + layer + "z";
              this.curLayer = layer;
            }
            if (this.curFg < 0 || !this.same(this.curFg, fg, false) || !this.same(this.curBg, bg, true)) {
              s += this.sgr(fg, bg);
              this.curFg = fg;
              this.curBg = bg;
            }
            s += ch.charCodeAt(0) === 27 ? "?" : ch;
            out += s;
            prev.ch[i] = ch;
            prev.fg[i] = fg;
            prev.bg[i] = bg;
            prev.layer[i] = layer;
            this.cx = x + 1;
            this.cy = y;
            if (this.cx >= g.cols) {
              this.cx = -1;
              this.cy = -1;
            }
            if (out.length > 4096) {
              this.sink.write(out);
              bytes += out.length;
              out = "";
            }
          }
        }
        if (cursor) {
          out += "\x1B[" + (cursor.y + 1) + ";" + (cursor.x + 1) + "H\x1B[?25h";
          this.cursorShown = true;
          this.cx = cursor.x;
          this.cy = cursor.y;
        }
        if (out.length) {
          this.sink.write(out);
          bytes += out.length;
        }
        this.lastBytes = bytes;
        this.deferred = deferred;
        return bytes;
      };
      return Writer2;
    })()
  );

  // build/render/art.js
  function readSauce(data) {
    if (data.length < 128)
      return null;
    var rec = data.substr(data.length - 128);
    if (rec.substr(0, 7) !== "SAUCE00")
      return null;
    var u8 = function(o) {
      return rec.charCodeAt(o) & 255;
    };
    var u16 = function(o) {
      return u8(o) | u8(o + 1) << 8;
    };
    var u32 = function(o) {
      return u16(o) | u16(o + 2) << 16;
    };
    var fileSize = u32(90), dataType = u8(94), fileType = u8(95), tinfo1 = u16(96), tinfo2 = u16(98), comments = u8(104), tflags = u8(105);
    var cols = 0, rows = 0, ice = false;
    if (dataType === 5) {
      cols = fileType * 2;
      rows = cols ? Math.floor(fileSize / (cols * 2)) : 0;
      ice = (tflags & 1) !== 0;
    } else if (dataType === 1) {
      cols = tinfo1;
      rows = tinfo2;
      ice = (tflags & 1) !== 0;
    }
    var dataEnd = data.length - 128;
    if (comments > 0) {
      var cpos = data.lastIndexOf("COMNT", dataEnd);
      if (cpos >= 0 && dataEnd - cpos === 5 + comments * 64)
        dataEnd = cpos;
    }
    if (dataEnd > 0 && data.charCodeAt(dataEnd - 1) === 26)
      dataEnd--;
    return { cols: cols, rows: rows, ice: ice, dataEnd: dataEnd };
  }
  function deIce(code, fg, bg) {
    if (bg < 8)
      return { code: code, fg: fg, bg: bg };
    if (fg === bg)
      return { code: 219, fg: bg, bg: 0 };
    if (code === 0 || code === 32 || code === 255)
      return { code: 219, fg: bg, bg: 0 };
    if (code === 219)
      return { code: 219, fg: fg, bg: 0 };
    if (fg < 8) {
      switch (code) {
        case 176:
          return { code: 178, fg: bg, bg: fg };
        case 177:
          return { code: 177, fg: bg, bg: fg };
        case 178:
          return { code: 176, fg: bg, bg: fg };
        case 220:
          return { code: 223, fg: bg, bg: fg };
        case 221:
          return { code: 222, fg: bg, bg: fg };
        case 222:
          return { code: 221, fg: bg, bg: fg };
        case 223:
          return { code: 220, fg: bg, bg: fg };
      }
    }
    return { code: code, fg: fg, bg: bg - 8 };
  }
  function stamp(g, x, y, code, fg, bg) {
    var c = deIce(code, fg, bg);
    g.put(x, y, String.fromCharCode(c.code), c.fg, c.bg);
  }
  function parseBin(data, cols) {
    var n = Math.floor(data.length / 2);
    var rows = Math.max(1, Math.ceil(n / cols));
    var g = new Grid(cols, rows);
    for (var i = 0; i < n; i++) {
      var code = data.charCodeAt(i * 2) & 255, attr = data.charCodeAt(i * 2 + 1) & 255;
      stamp(g, i % cols, Math.floor(i / cols), code, attr & 15, attr >> 4 & 15);
    }
    return g;
  }
  function parseAnsi(data, cols, maxRows) {
    var rows = Math.max(1, maxRows);
    var g = new Grid(cols, rows);
    var x = 0, y = 0, fg = 7, bg = 0, bold = false, blink = false, sx = 0, sy = 0, used = 1;
    var attrFg = function() {
      return fg + (bold ? 8 : 0);
    };
    var attrBg = function() {
      return bg + (blink ? 8 : 0);
    };
    var i = 0;
    var len = data.length;
    var newline = function() {
      x = 0;
      y++;
    };
    while (i < len) {
      var c = data.charCodeAt(i);
      if (c === 27 && data.charAt(i + 1) === "[") {
        var j = i + 2, params = "";
        while (j < len && /[0-9;?]/.test(data.charAt(j)))
          params += data.charAt(j++);
        var cmd = data.charAt(j);
        var p = params.split(";").map(function(v2) {
          return v2 === "" ? NaN : parseInt(v2, 10);
        });
        var p0 = isNaN(p[0]) ? 1 : p[0];
        switch (cmd) {
          case "m":
            if (!params.length) {
              fg = 7;
              bg = 0;
              bold = false;
              blink = false;
            }
            for (var k = 0; k < p.length; k++) {
              var v = p[k];
              if (isNaN(v) || v === 0) {
                fg = 7;
                bg = 0;
                bold = false;
                blink = false;
              } else if (v === 1)
                bold = true;
              else if (v === 5)
                blink = true;
              else if (v === 22)
                bold = false;
              else if (v === 25)
                blink = false;
              else if (v >= 30 && v <= 37)
                fg = CGA_TO_ANSI[v - 30];
              else if (v >= 40 && v <= 47)
                bg = CGA_TO_ANSI[v - 40];
              else if (v >= 90 && v <= 97) {
                fg = CGA_TO_ANSI[v - 90];
                bold = true;
              } else if (v >= 100 && v <= 107) {
                bg = CGA_TO_ANSI[v - 100];
                blink = true;
              }
            }
            break;
          case "A":
            y = Math.max(0, y - p0);
            break;
          case "B":
            y = Math.min(rows - 1, y + p0);
            break;
          case "C":
            x = Math.min(cols - 1, x + p0);
            break;
          case "D":
            x = Math.max(0, x - p0);
            break;
          case "H":
          case "f": {
            var r = p0, cc = isNaN(p[1]) ? 1 : p[1];
            y = Math.max(0, r - 1);
            x = Math.max(0, cc - 1);
            break;
          }
          case "J":
            if (p0 === 2 || p[0] === 2) {
              g.clear(0);
              x = 0;
              y = 0;
            }
            break;
          case "K":
            for (var k = x; k < cols; k++)
              g.put(k, y, " ", 7, 0);
            break;
          case "s":
            sx = x;
            sy = y;
            break;
          case "u":
            x = sx;
            y = sy;
            break;
          default:
            break;
        }
        i = j + 1;
        continue;
      }
      i++;
      if (c === 13) {
        x = 0;
        continue;
      }
      if (c === 10) {
        newline();
        if (y >= rows)
          break;
        continue;
      }
      if (c === 26)
        break;
      if (c === 9) {
        x = Math.min(cols - 1, (Math.floor(x / 8) + 1) * 8);
        continue;
      }
      if (c === 27)
        continue;
      if (x >= cols) {
        newline();
        if (y >= rows)
          break;
      }
      stamp(g, x, y, c, attrFg(), attrBg());
      used = Math.max(used, y + 1);
      x++;
    }
    g.rows = Math.min(rows, Math.max(used, 1));
    var n = g.rows * g.cols;
    g.ch.length = n;
    g.fg.length = n;
    g.bg.length = n;
    g.layer.length = n;
    g.amb.length = n;
    return g;
  }
  function parseArt(data, ext, name, maxRows) {
    var sauce = readSauce(data);
    var body = sauce ? data.substr(0, sauce.dataEnd) : data;
    ext = ext.toLowerCase();
    if (ext === ".bin") {
      var cols_1 = sauce && sauce.cols ? sauce.cols : 160 / 2;
      return { grid: parseBin(body, cols_1), name: name };
    }
    if (ext === ".xb" || ext === ".xbin")
      return null;
    var cols = sauce && sauce.cols ? sauce.cols : 80;
    var rows = sauce && sauce.rows ? sauce.rows : maxRows;
    return { grid: parseAnsi(body, cols, Math.max(rows, 1)), name: name };
  }

  // build/probe/size.js
  var SIZE_PROBE = "\x1B[s\x1B[999;999H\x1B[6n\x1B[u";
  function probeSize(term, timeoutMs) {
    if (!term.ansi())
      return null;
    term.write(SIZE_PROBE);
    return readCpr(term, timeoutMs);
  }
  function readCpr(term, timeoutMs) {
    var deadline = Date.now() + Math.max(1, timeoutMs);
    var captured = "";
    var pattern = /\x1b\[(\d+);(\d+)R/;
    while (captured.length < 64 && Date.now() < deadline) {
      var remaining = deadline - Date.now();
      var v = term.readByte(Math.max(1, Math.min(50, remaining)));
      if (v < 0)
        continue;
      captured += String.fromCharCode(v & 255);
      var m = pattern.exec(captured);
      if (m) {
        var idx = m.index || 0;
        var leftovers = captured.substring(0, idx) + captured.substring(idx + m[0].length);
        if (leftovers)
          term.unget(leftovers);
        var rows = parseInt(m[1], 10), cols = parseInt(m[2], 10);
        if (rows >= 10 && cols >= 40 && rows <= 200 && cols <= 400)
          return { cols: cols, rows: rows };
        return null;
      }
    }
    if (captured)
      term.unget(captured);
    return null;
  }

  // build/chrome/chrome.js
  var SCRAMBLE = "!@#$%&*01<>/\\";
  function decoded(handle, st) {
    var ph = st.tier === "full" ? st.t % 12 : 9;
    var out = "";
    for (var i = 0; i < handle.length; i++)
      out += ph < 1.2 && i >= ph / 1.2 * handle.length ? SCRAMBLE.charAt(Math.floor(st.rng() * SCRAMBLE.length)) : handle.charAt(i);
    return out;
  }
  function compositionLeft(size) {
    return size.cols > 80 ? Math.floor((size.cols - 80) / 2) : 0;
  }
  function drawChrome(g, core, skin, st) {
    var hot = [];
    var rows = g.rows, cols = g.cols;
    var left = compositionLeft({ cols: cols, rows: rows });
    var right = cols > 80 ? left + 80 : cols;
    var p = core.panel, bar = core.bar();
    g.curLayer = 0;
    g.curAmbient = false;
    g.fill(0, rows - 2, cols, 2, " ", 7, 0);
    var hint;
    if (p)
      hint = " choose  Enter select  Esc back";
    else if (core.sel) {
      var item = bar[core.sel];
      hint = "Enter: " + (item ? item.label.toLowerCase() : "") + "    more";
    } else if (core.mode === "password")
      hint = "Password, then Enter. Esc: not you?";
    else
      hint = "Name or email, then Enter.  more";
    g.text(left + 1, rows - 2, hint, 15);
    var b = core.rt.board;
    var info2 = "web or ssh -p " + b.sshPort + ": ", host = b.host;
    if (left + 1 + hint.length + 2 + info2.length + host.length < right) {
      g.text(right - 1 - info2.length - host.length, rows - 2, info2, 8);
      g.text(right - 1 - host.length, rows - 2, host, 11);
    }
    var x = left;
    var badgeW = bar[bar.length - 1] ? bar[bar.length - 1].label.length + 2 : 0;
    for (var i = 0; i < bar.length - 1; i++) {
      var item = bar[i];
      var lab = " " + item.label + " ";
      if (x + lab.length > right - badgeW - 1)
        break;
      var on = !p && i === core.sel;
      g.text(x, rows - 1, lab, on ? skin.hiFg : p ? 8 : skin.barFg, on ? skin.hiBg : 0);
      hot.push({ x0: x, x1: x + lab.length, y: rows - 1, bar: i });
      x += lab.length + 1;
    }
    var bi = bar.length - 1;
    var bx = right - 1 - (core.handle.length + 8), on2 = !p && core.sel === bi;
    g.text(bx, rows - 1, " sysop ", on2 ? skin.hiFg : 8, on2 ? skin.hiBg : 0);
    g.text(bx + 7, rows - 1, decoded(core.handle, st) + " ", on2 ? skin.hiFg : 10, on2 ? skin.hiBg : 0);
    hot.push({ x0: bx, x1: right - 1, y: rows - 1, bar: bi });
    if (p) {
      st.cursor = null;
      drawPanel(g, core, p, skin, st, hot);
    }
    return hot;
  }
  function panelWidth(cols) {
    return cols >= 100 ? 70 : 58;
  }
  function drawPanel(g, core, p, skin, st, hot) {
    var cols = g.cols, R = g.rows;
    var w = panelWidth(cols), x = Math.floor((cols - w) / 2);
    var up = function(v) {
      return skin.upper ? v.toUpperCase() : v;
    };
    var rows = [];
    for (var i = 0; i < p.body.length; i++)
      rows.push({ text: p.body[i] });
    if (p.fields.length)
      rows.push({ text: "" });
    for (var i = 0; i < p.fields.length; i++) {
      var f = p.fields[i];
      if (f.multi) {
        rows.push({ field: f, i: i, label: true });
        var ls = wrap(f.value + (p.focus === i ? "_" : ""), w - 8);
        while (ls.length < 3)
          ls.push("");
        var tail = ls.slice(-3);
        for (var k = 0; k < tail.length; k++)
          rows.push({ field: f, i: i, line: tail[k] });
      } else
        rows.push({ field: f, i: i });
    }
    if (p.note) {
      rows.push({ text: "" });
      var nl = wrap(p.note, w - 6);
      for (var k = 0; k < nl.length; k++)
        rows.push({ text: nl[k], note: true });
    }
    rows.push({ text: "" });
    for (var i = 0; i < p.items.length; i++)
      rows.push({ item: p.items[i], itemIndex: p.fields.length + i });
    var h = rows.length + 3, y = Math.max(0, Math.floor((R - 2 - h) / 2));
    g.curLayer = 0;
    g.curAmbient = false;
    g.fill(x, y, w, h, " ", 7, skin.bg);
    g.box(x, y, w, h, skin.fg, skin.bg, !!skin.dbl);
    g.text(x + 2, y, " " + up(p.title) + " ", skin.title, skin.bg);
    for (var r = 0; r < rows.length; r++) {
      var row = rows[r], yy = y + 2 + r;
      if (row.item) {
        var idx = row.itemIndex, on = p.focus === idx, lab = (on ? "  " : "   ") + up(row.item.label) + " ";
        g.text(x + 3, yy, lab, on ? skin.hiFg : 15, on ? skin.hiBg : skin.bg);
        hot.push({ x0: x + 3, x1: x + 3 + lab.length, y: yy, panelRow: idx });
      } else if (row.field) {
        var f = row.field, idx = row.i, focused = p.focus === idx;
        if (row.label || !f.multi)
          g.text(x + 3, yy, up(f.label), focused ? skin.title : 8, skin.bg);
        if (!f.multi) {
          var shown = f.mask ? repeat("*", f.value.length) : f.value, fx = x + 23, fw = w - 26;
          g.fill(fx, yy, fw, 1, " ", 15, 0);
          g.text(fx, yy, shown.length > fw - 1 ? shown.substr(shown.length - (fw - 1)) : shown, 15, 0);
          if (focused)
            st.cursor = { x: fx + Math.min(shown.length, fw - 1), y: yy };
        } else if (!row.label) {
          g.fill(x + 5, yy, w - 8, 1, " ", 15, 0);
          g.text(x + 5, yy, row.line, 15, 0);
          if (focused)
            st.cursor = { x: x + 5 + Math.min(row.line.length, w - 9), y: yy };
        }
        hot.push({ x0: x + 3, x1: x + w - 3, y: yy, panelRow: idx });
      } else
        g.text(x + 3, yy, row.text, row.note ? 14 : 7, skin.bg);
    }
  }

  // build/select/selector.js
  function eligible(views, tier, size) {
    return views.filter(function(v) {
      return v.tiers.indexOf(tier) >= 0 && v.minSize.cols <= size.cols && v.minSize.rows <= size.rows;
    });
  }
  function selectView(inp) {
    var list = eligible(inp.views, inp.tier, inp.size);
    var fallback2 = inp.views[0];
    if (!list.length)
      return fallback2;
    if (inp.forced) {
      for (var i = 0; i < list.length; i++)
        if (list[i].id === inp.forced)
          return list[i];
    }
    var pool = list.filter(function(v2) {
      return v2.id !== inp.lastView;
    });
    if (!pool.length)
      pool = list;
    var total = 0;
    var w = [];
    for (var i = 0; i < pool.length; i++) {
      var v = pool[i];
      var wt = inp.weights[v.id] !== void 0 ? inp.weights[v.id] : v.weight;
      if (inp.bonus && inp.bonus[v.id])
        wt *= inp.bonus[v.id];
      if (wt < 0)
        wt = 0;
      w.push(wt);
      total += wt;
    }
    if (total <= 0)
      return pool[0];
    var r = inp.rng.next() * total;
    for (var i = 0; i < pool.length; i++) {
      r -= w[i];
      if (r < 0)
        return pool[i];
    }
    return pool[pool.length - 1];
  }

  // build/app.js
  var MELT_SECONDS = 1.1;
  function carried(k) {
    return k.length === 1 && k > " " ? k : "";
  }
  function frameIntervalMs(tier) {
    return tier === "full" ? 50 : tier === "lite" ? 250 : 0;
  }
  function budgetFor(tier) {
    return tier === "full" ? 0 : tier === "lite" ? 1200 : 0;
  }
  var Session = (
    /** @class */
    (function() {
      function Session2(rt, cfg, views) {
        this.rt = rt;
        this.cfg = cfg;
        this.views = views;
        this.lastHotSig = "";
        this.lastSizeProbe = 0;
        this.lastFrame = 0;
        this.artGrid = null;
        this.meltDelay = [];
        this.meltAt = 0;
        this.melting = false;
        this.layersEnabled = false;
        this.layerTable = {};
        this.hot = [];
        var term = rt.term;
        this.writer = new Writer(term);
        this.start = rt.clock.now();
        this.size = { cols: term.cols() || 80, rows: term.rows() || 24 };
        this.tier = cfg.tier || rt.link.tier();
        this.depth = cfg.color || "16";
        this.writer.depth = this.depth;
        this.core = new LoginCore(rt, cfg.core);
        this.view = views[0];
        this.grid = new Grid(this.size.cols, this.size.rows);
        this.ctx = this.makeCtx();
      }
      Session2.prototype.makeCtx = function() {
        var self = this;
        return {
          core: this.core,
          rt: this.rt,
          size: this.size,
          tier: this.tier,
          depth: this.depth,
          cursor: null,
          layerOf: function(band) {
            return self.layersEnabled ? self.layerTable[band] || 0 : 0;
          }
        };
      };
      Session2.prototype.now = function() {
        return (this.rt.clock.now() - this.start) / 1e3;
      };
      Session2.prototype.pickArt = function() {
        var files = this.rt.art.list();
        if (!files.length)
          return null;
        var path = files[Math.floor(this.rt.rng.next() * files.length)];
        var data = this.rt.art.read(path);
        if (!data || !data.length)
          return null;
        var dot = path.lastIndexOf(".");
        var ext = dot >= 0 ? path.substr(dot) : "";
        try {
          return parseArt(data, ext, path, this.size.rows);
        } catch (e) {
          this.rt.log.warn("art parse failed " + path + ": " + e);
          return null;
        }
      };
      Session2.prototype.artStage = function() {
        var term = this.rt.term;
        var art = this.pickArt();
        if (!art)
          return "";
        var screen = new Grid(this.size.cols, this.size.rows);
        var g = art.grid;
        var ox = Math.max(0, Math.floor((this.size.cols - g.cols) / 2));
        var visibleRows = Math.min(g.rows, this.size.rows);
        screen.blit(g, ox, 0);
        this.artGrid = screen;
        var rowsPerStep = this.tier === "full" ? 3 : 1;
        var stepMs = this.tier === "full" ? 50 : 120;
        var partial = new Grid(this.size.cols, this.size.rows);
        this.writer.reset();
        if (this.tier === "static") {
          this.writer.flush(screen, null);
        } else {
          for (var shown = 0; shown < visibleRows; shown += rowsPerStep) {
            for (var y = shown; y < Math.min(visibleRows, shown + rowsPerStep); y++)
              for (var x = 0; x < this.size.cols; x++) {
                var c = screen.cell(x, y);
                partial.put(x, y, c.ch, c.fg, c.bg);
              }
            this.writer.flush(partial, null);
            var k = term.readKey(stepMs);
            if (k) {
              this.writer.flush(screen, null);
              return carried(k);
            }
            if (!term.online())
              return "";
          }
        }
        var deadline = this.cfg.artTimeoutS > 0 ? this.rt.clock.now() + this.cfg.artTimeoutS * 1e3 : 0;
        for (; ; ) {
          var k = term.readKey(100);
          if (k)
            return carried(k);
          if (!term.online())
            return "";
          if (deadline && this.rt.clock.now() >= deadline)
            return "";
        }
      };
      Session2.prototype.select = function() {
        var ipState = this.rt.store.ip(this.rt.client.ip);
        this.view = selectView({
          views: this.views,
          tier: this.tier,
          size: this.size,
          lastView: ipState.lastView || null,
          forced: this.cfg.view,
          weights: this.cfg.weights,
          rng: this.rt.rng
        });
        ipState.lastView = this.view.id;
        this.rt.store.setIp(this.rt.client.ip, ipState);
        this.ctx = this.makeCtx();
        this.view.reset(this.ctx);
        var self = this;
        this.core.on(function(e) {
          self.view.onEvent(e, self.ctx);
        });
      };
      Session2.prototype.switchView = function(dir) {
        var list = this.views;
        var i = list.indexOf(this.view);
        i = (i + dir + list.length) % list.length;
        this.view = list[i];
        this.ctx = this.makeCtx();
        this.view.reset(this.ctx);
        this.writer.invalidate();
        this.core.dirty = true;
      };
      Session2.prototype.setTier = function(t) {
        if (t === this.tier)
          return;
        this.tier = t;
        this.writer.budget = budgetFor(t);
        this.ctx = this.makeCtx();
        this.view.reset(this.ctx);
        this.core.dirty = true;
        this.rt.log.info("future-login tier -> " + t);
      };
      Session2.prototype.setDepth = function(d) {
        this.depth = d;
        this.writer.depth = d;
        this.ctx = this.makeCtx();
        this.writer.invalidate();
        this.core.dirty = true;
      };
      Session2.prototype.resize = function(size) {
        if (size.cols === this.size.cols && size.rows === this.size.rows)
          return;
        this.size = size;
        this.grid = new Grid(size.cols, size.rows);
        this.ctx = this.makeCtx();
        this.view.reset(this.ctx);
        this.writer.reset();
        this.core.dirty = true;
      };
      Session2.prototype.startMelt = function() {
        if (!this.artGrid || this.tier === "static") {
          this.artGrid = null;
          return;
        }
        this.meltDelay = [];
        for (var x = 0; x < this.size.cols; x++)
          this.meltDelay.push(this.rt.rng.next() * 0.35);
        this.meltAt = this.now();
        this.melting = true;
      };
      Session2.prototype.drawMelt = function(g) {
        var art = this.artGrid, age = this.now() - this.meltAt;
        if (age > MELT_SECONDS) {
          this.melting = false;
          this.artGrid = null;
          return;
        }
        for (var x = 0; x < this.size.cols; x++) {
          var a = Math.max(0, age - this.meltDelay[x]), off = Math.floor(a * a * 70);
          for (var y = this.size.rows - 1; y >= 0; y--) {
            var sy = y - off;
            if (sy < 0)
              break;
            var c = art.cell(x, sy);
            if (c.ch === " " && c.bg === 0)
              continue;
            g.put(x, y, c.ch, c.fg, c.bg);
          }
        }
      };
      Session2.prototype.registerHotspots = function(hot) {
        var sig = "";
        for (var i = 0; i < hot.length; i++) {
          var h = hot[i];
          sig += h.x0 + "," + h.x1 + "," + h.y + ";";
        }
        this.hot = hot;
        if (sig === this.lastHotSig)
          return;
        this.lastHotSig = sig;
        var term = this.rt.term;
        term.clearHotspots();
        for (var i = 0; i < hot.length; i++) {
          var h = hot[i];
          term.addHotspot("|m" + i + "|", h.x0, h.x1 - 1, h.y);
        }
      };
      Session2.prototype.clickToken = function(tok) {
        var m = /^\|m(\d+)\|$/.exec(tok);
        if (!m)
          return;
        var h = this.hot[parseInt(m[1], 10)];
        if (!h)
          return;
        if (h.panelRow !== void 0)
          this.core.clickPanel(h.panelRow);
        else if (h.bar !== void 0)
          this.core.clickBar(h.bar);
      };
      Session2.prototype.sysopKey = function(k) {
        if (!this.core.sysopMode)
          return false;
        if (k === "]") {
          this.switchView(1);
          return true;
        }
        if (k === "[") {
          this.switchView(-1);
          return true;
        }
        if (k === "}") {
          this.setTier(this.tier === "full" ? "lite" : this.tier === "lite" ? "static" : "full");
          return true;
        }
        if (k === "{") {
          this.setTier(this.tier === "full" ? "static" : this.tier === "static" ? "lite" : "full");
          return true;
        }
        if (k === "\\") {
          this.setDepth(this.depth === "16" ? "256" : this.depth === "256" ? "true" : "16");
          return true;
        }
        if (k === "=") {
          var r = this.rt.link.reading();
          this.core.say("view " + this.view.id + " tier " + this.tier + " color " + this.depth + " size " + this.size.cols + "x" + this.size.rows + (r ? " link " + r.kbps.toFixed(1) + " KB/s" : ""), "info");
          return true;
        }
        return false;
      };
      Session2.prototype.draw = function() {
        var _this = this;
        var t = this.now(), g = this.grid;
        this.ctx.cursor = null;
        this.view.draw(g, t, this.ctx);
        var st = { tier: this.tier, t: t, blink: Math.floor(t * 2) % 2 === 0, rng: function() {
          return _this.rt.rng.next();
        }, cursor: null };
        var hot = drawChrome(g, this.core, this.view.skin, st);
        if (this.core.panel)
          this.ctx.cursor = st.cursor;
        if (this.melting)
          this.drawMelt(g);
        this.registerHotspots(hot);
        this.writer.flush(g, this.core.mode === "success" || this.core.mode === "handoff" ? null : this.ctx.cursor);
        this.core.dirty = false;
        this.lastFrame = t;
      };
      Session2.prototype.run = function(initialKey) {
        var term = this.rt.term, core = this.core, cfg = this.cfg;
        this.writer.budget = budgetFor(this.tier);
        term.mouseOn();
        if (initialKey)
          core.input(initialKey);
        this.startMelt();
        this.writer.reset();
        this.draw();
        var interval = frameIntervalMs(this.tier);
        while (core.mode !== "handoff") {
          if (!term.online()) {
            core.handoff = "hangup";
            break;
          }
          var k = term.readKey(cfg.inputPollMs);
          if (k) {
            if (k.charAt(0) === "|" && k.length > 2)
              this.clickToken(k);
            else if (!this.sysopKey(k))
              core.input(k);
          } else if (core.mode === "name" && core.idleSeconds() > 2 && this.rt.clock.now() - this.lastSizeProbe > 1500) {
            this.lastSizeProbe = this.rt.clock.now();
            var s = probeSize(term, 400);
            if (s)
              this.resize(s);
          }
          core.tick();
          if (core.mode === "success" && core.modeAge() * 1e3 >= cfg.successHoldMs)
            core.finish(core.handoff || "logon");
          var t = this.now();
          var due = interval ? (t - this.lastFrame) * 1e3 >= interval : false;
          if (core.dirty || due || this.melting)
            this.draw();
        }
        term.clearHotspots();
        term.mouseOff();
        this.writer.reset();
        return core.handoff || "hangup";
      };
      return Session2;
    })()
  );
  function runSession(rt, cfg, views, hooks) {
    var s = new Session(rt, cfg, views);
    var probed = probeSize(rt.term, 1500);
    if (probed)
      s.resize(probed);
    var key = s.artStage();
    s.select();
    var handoff = s.run(key);
    var res = { handoff: handoff, core: s.core, view: s.view, size: s.size, tier: s.tier, depth: s.depth };
    if (hooks && hooks.beforeHandoff)
      hooks.beforeHandoff(res);
    return res;
  }

  // build/views/classic.js
  var HEADER_GRADIENT = [13, 12, 14, 10, 11, 9, 11, 10, 14, 12];
  var ClassicView = (
    /** @class */
    (function() {
      function ClassicView2() {
        this.id = "classic";
        this.name = "Classic";
        this.weight = 1;
        this.tiers = ["full", "lite", "static"];
        this.minSize = { cols: 80, rows: 24 };
        this.skin = { fg: 12, bg: 0, title: 14, hiFg: 15, hiBg: 5, barFg: 7, dbl: true };
        this.depth = { bands: ["content", "card", "canvas", "backdrop"], depths: { content: 0.08, card: 0.22, canvas: 0.85, backdrop: 1 } };
        this.stars = [];
        this.flies = [];
        this.gradOffset = 0;
        this.lastTick = 0;
      }
      ClassicView2.prototype.reset = function(ctx) {
        this.stars = [];
        this.flies = [];
        var rnd = ctx.rt.rng;
        var n = Math.floor(ctx.size.cols * ctx.size.rows / 28);
        for (var i = 0; i < n; i++)
          this.stars.push({ x: Math.floor(rnd.next() * ctx.size.cols), y: Math.floor(rnd.next() * (ctx.size.rows - 2)), k: rnd.next() });
        for (var i = 0; i < 6; i++)
          this.flies.push({ x: rnd.next() * ctx.size.cols, y: rnd.next() * (ctx.size.rows - 2), vx: (rnd.next() - 0.5) * 6, vy: (rnd.next() - 0.5) * 2, ph: rnd.next() * 6 });
      };
      ClassicView2.prototype.onEvent = function(e, ctx) {
        if (e === "success")
          for (var i = 0; i < this.flies.length; i++)
            this.flies[i].ph = i;
        void ctx;
      };
      ClassicView2.prototype.draw = function(g, t, ctx) {
        var core = ctx.core, size = ctx.size, animate = ctx.tier === "full";
        var left = compositionLeft(size);
        g.curLayer = ctx.layerOf("backdrop");
        g.curAmbient = false;
        g.clear(0);
        g.curLayer = ctx.layerOf("canvas");
        g.curAmbient = true;
        for (var i = 0; i < this.stars.length; i++) {
          var s = this.stars[i];
          var tw = animate ? Math.sin(t * 1.5 + s.k * 20) > 0.7 : s.k > 0.6;
          g.put(s.x, s.y, s.k > 0.8 ? "*" : ".", tw ? 15 : 8);
        }
        if (ctx.tier !== "static") {
          var dt = this.lastTick ? Math.min(0.25, t - this.lastTick) : 0;
          this.lastTick = t;
          for (var i = 0; i < this.flies.length; i++) {
            var f = this.flies[i];
            if (animate) {
              f.x += f.vx * dt;
              f.y += f.vy * dt;
              if (f.x < 0 || f.x >= size.cols)
                f.vx = -f.vx;
              if (f.y < 0 || f.y >= size.rows - 2)
                f.vy = -f.vy;
            }
            var on = Math.sin(t * 2 + f.ph) > 0.2;
            g.put(f.x, f.y, on ? "\xF9" : "\xFA", on ? 14 : 6);
          }
        }
        var cardW = 70, cardH = 8;
        var cx = left + Math.floor((Math.min(80, size.cols) - cardW) / 2), cy = Math.max(1, Math.floor((size.rows - 2 - cardH) / 2) - 1);
        g.curLayer = ctx.layerOf("card");
        g.curAmbient = false;
        g.fill(cx, cy, cardW, cardH, " ", 7, 0);
        g.box(cx, cy, cardW, cardH, 12, 0, true);
        g.curLayer = ctx.layerOf("content");
        var title = ctx.rt.board.name;
        if (animate)
          this.gradOffset = Math.floor(t * 8);
        var shine = ctx.tier === "lite" ? Math.floor(t * 4) % (title.length * 2) : -1;
        for (var i = 0; i < title.length; i++) {
          var col = HEADER_GRADIENT[(this.gradOffset + i) % HEADER_GRADIENT.length];
          if (i === shine)
            col = 15;
          g.put(cx + 3 + i, cy + 1, title.charAt(i), col);
        }
        g.text(cx + cardW - 3 - 11, cy + 1, "node " + ctx.rt.board.nodeNum + " of " + ctx.rt.board.nodeCount, 8);
        var pass = core.mode === "password", done = core.mode === "success";
        var label = pass ? "Password" : "Name or email";
        g.text(cx + 3, cy + 3, label, 11);
        g.text(cx + 3 + label.length, cy + 3, " : ", 14);
        var fx = cx + 3 + label.length + 3;
        var shown = done ? core.userName() : core.fieldText();
        g.text(fx, cy + 3, shown, 13);
        if (!done && !core.panel)
          ctx.cursor = { x: fx + shown.length, y: cy + 3 };
        if (core.acct && !done)
          g.text(cx + 3, cy + 4, "signing in as " + core.acct.alias, 8);
        if (core.msg)
          g.text(cx + 3, cy + 5, core.msg.substr(0, cardW - 6), core.msgKind === "ok" ? 10 : core.msgKind === "bad" ? 12 : 11);
        g.text(cx + 3, cy + 6, "type NEW to join", 8);
        if (done) {
          var age = core.modeAge();
          var w = Math.min(cardW - 2, Math.floor(age * 60));
          g.fill(cx + 1, cy + cardH - 1, w, 1, "\xDF", 10);
        }
      };
      return ClassicView2;
    })()
  );

  // build/views/all.js
  function createViews() {
    return [new ClassicView()];
  }
  var VIEWS = createViews();

  // build/entry.js
  var SS_USERON = 1 << 3;
  var NODE_LOGON = 1;
  var MODULE_DIR = "/sbbs/xtrn/future-login/";
  var OLD_MODULE = MODULE_DIR + "future-login.js";
  function loadConfig() {
    try {
      var f = new File(MODULE_DIR + "future-login.ini");
      if (f.open("r")) {
        var raw = f.read(f.length);
        f.close();
        return configFromIni(raw);
      }
    } catch (e) {
      log(LOG_WARNING, "future-login config: " + e);
    }
    return defaultConfig();
  }
  function fallback(reason) {
    log(LOG_ERR, "future-login: " + reason + "; falling back to the previous module");
    try {
      console.write("\x1B[0m\x1B[2J\x1B[H");
    } catch (e) {
    }
    load(OLD_MODULE);
  }
  function main() {
    var cfg = loadConfig();
    var rt = createSbbsRuntime({ host: cfg.host, webUrl: cfg.webUrl, debug: cfg.debug });
    try {
      if (cfg.inactiveHangup && cfg.inactiveHangup < console.max_socket_inactivity && !rt.term.ansi())
        console.max_socket_inactivity = cfg.inactiveHangup;
    } catch (e) {
    }
    if (bbs.sys_status & SS_USERON) {
      bbs.logout();
      try {
        var n = system.node_list[bbs.node_num - 1];
        if (n)
          n.status = NODE_LOGON;
      } catch (e) {
      }
    }
    var res = runSession(rt, cfg, VIEWS);
    rt.log.info("view " + res.view.id + " tier " + res.tier + " color " + res.depth + " size " + res.size.cols + "x" + res.size.rows + " -> " + res.handoff);
    switch (res.handoff) {
      case "logon":
      case "guest":
        bbs.logon();
        exit();
        return;
      case "signup":
        load(system.mods_dir + "future_signup/future_signup.js");
        return;
      default:
        if (bbs.online)
          bbs.hangup();
        return;
    }
  }
  (function() {
    if (typeof bbs === "undefined" || typeof console === "undefined" || !console.write)
      return;
    var signedIn = false;
    try {
      main();
      signedIn = true;
    } catch (e) {
      var err = e;
      var where = err && err.fileName ? " (" + err.fileName + ":" + (err.lineNumber || "?") + ")" : "";
      if (!signedIn && !(bbs.sys_status & SS_USERON))
        fallback("crashed: " + (err && err.message ? err.message : String(e)) + where);
      else
        log(LOG_ERR, "future-login: error after sign-in: " + String(e) + where);
    }
  })();
})();
