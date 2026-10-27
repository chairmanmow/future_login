"use strict";
(function() {
  // node_modules/tslib/tslib.es6.mjs
  var extendStatics = function(d, b) {
    extendStatics = Object.setPrototypeOf || { __proto__: [] } instanceof Array && function(d2, b2) {
      d2.__proto__ = b2;
    } || function(d2, b2) {
      for (var p in b2) if (Object.prototype.hasOwnProperty.call(b2, p)) d2[p] = b2[p];
    };
    return extendStatics(d, b);
  };
  function __extends(d, b) {
    if (typeof b !== "function" && b !== null)
      throw new TypeError("Class extends value " + String(b) + " is not a constructor or null");
    extendStatics(d, b);
    function __() {
      this.constructor = d;
    }
    d.prototype = b === null ? Object.create(b) : (__.prototype = b.prototype, new __());
  }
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
  function padLeft(s, n, ch) {
    return s.length >= n ? s : repeat(ch || " ", n - s.length) + s;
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
    nudgeSeconds: 15,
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
        this.touched = false;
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
            return _this.openPanel("join");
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
      LoginCore2.prototype.wake = function() {
        this.lastKeyAt = this.now();
      };
      LoginCore2.prototype.tick = function() {
        if (this.mode === "name" && !this.panel && !this.touched && !this.nudged && this.idleSeconds() >= this.opts.nudgeSeconds) {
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
      LoginCore2.prototype.acceptAccount = function(a, note2) {
        this.acct = a;
        this.attempts = 0;
        this.field = "";
        this.say(note2 || a.alias + " found. Now your password", "ok");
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
      LoginCore2.prototype.fld = function(label, max, mask2, init, submit) {
        var f = { label: label, max: max, mask: mask2, value: init };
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
              title: "Need a hand?",
              say: "Need a hand?",
              body: ["Have an account? Go back and type your name.", "Otherwise, pick one of these:"],
              items: [
                this.it("Back to sign in", close),
                this.it("I can't get in", this.go("stuck")),
                this.it("What is this place?", this.go("about")),
                this.it("Message the sysop, " + H, this.go("contact")),
                this.it("I'm new here", this.go("join"))
              ]
            };
          case "join":
            return {
              title: "Make a new account?",
              say: "Want to join?",
              body: ["Signup leaves this screen. You pick a name and a", "password, then sign in with them from now on.", "Already have an account? Go back and sign in."],
              items: [this.it("No, back to sign in", close), this.it("Yes, sign me up", function() {
                return _this.startSignup();
              })]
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
            }), this.it("I'm new here", this.go("join")), this.it("Message the sysop", this.go("contact", { name: name })));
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
              items: [this.it("Join now", this.go("join")), this.it("I already have an account", close)]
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
        this.touched = true;
        if (this.mode === "success" || this.mode === "handoff")
          return;
        if (key === "Delete")
          key = "Backspace";
        if (this.panel)
          this.panelKey(key);
        else
          this.homeKey(key);
      };
      LoginCore2.prototype.clickBar = function(i) {
        if (this.panel || this.mode === "success" || this.mode === "handoff")
          return;
        this.lastKeyAt = this.now();
        this.touched = true;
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
        this.touched = true;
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
      rotateSeconds: 60,
      successHoldMs: 2600,
      view: null,
      weights: {},
      tier: null,
      color: null,
      sound: true,
      soundDir: "",
      depth3d: true,
      host: "",
      webUrl: "",
      inactiveHangup: 30,
      linkProbeIntervalS: 10,
      depthSpread: 3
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
  function onOff(v, d) {
    if (v === void 0 || v === "")
      return d;
    return !/^(off|false|no|0)$/i.test(v);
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
    cfg.rotateSeconds = num(s["rotate_seconds"], cfg.rotateSeconds);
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
    cfg.sound = onOff(s["sound"], true);
    cfg.soundDir = s["sound_dir"] || "";
    cfg.depth3d = onOff(s["depth3d"], true) && onOff(s["scene3d.text_depth"], true);
    cfg.depthSpread = Math.max(0.5, Math.min(8, num(s["scene3d.text_depth_spread"], 3)));
    cfg.host = s["host"] || "";
    cfg.webUrl = s["web_url"] || "";
    cfg.inactiveHangup = num(s["inactive_hangup"], 30);
    cfg.linkProbeIntervalS = num(s["link_probe_interval"], 10);
    return cfg;
  }

  // build/runtime/escape.js
  function swallowSequence(readMore) {
    var first = readMore();
    if (!first)
      return "";
    var seq = "\x1B" + first;
    if (first === "[") {
      for (var i = 0; i < 64; i++) {
        var c = readMore();
        if (!c)
          break;
        seq += c;
        var code = c.charCodeAt(0);
        if (code >= 64 && code <= 126)
          break;
      }
      return seq;
    }
    if (first === "P" || first === "_" || first === "]" || first === "^" || first === "X") {
      for (var i = 0; i < 512; i++) {
        var c = readMore();
        if (!c)
          break;
        seq += c;
        if (c === "\x07")
          break;
        if (c === "\\" && seq.charAt(seq.length - 2) === "\x1B")
          break;
      }
      return seq;
    }
    if (first === "O") {
      var c = readMore();
      return seq + (c || "");
    }
    return seq;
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
        if (k === "\x1B") {
          var seq = swallowSequence(function() {
            return console.inkey(K_NOECHO | K_NOSPIN, 25);
          });
          if (!seq)
            return "Escape";
          try {
            log(LOG_DEBUG, "future-login dropped terminal reply " + JSON.stringify(seq));
          } catch (e) {
          }
          return "";
        }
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
      SbbsLink2.prototype.roundTrip = function() {
        try {
          return this.lib ? this.lib.roundTrip() : null;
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
  var SbbsSounds = (
    /** @class */
    (function() {
      function SbbsSounds2(dir) {
        this.dir = dir;
      }
      SbbsSounds2.prototype.list = function() {
        var out = [];
        var subs = [];
        try {
          subs = directory(this.dir + "*");
        } catch (e) {
          return out;
        }
        for (var i = 0; i < subs.length; i++) {
          var sub = subs[i].replace(/[\\/]+$/, "");
          var base = sub.substr(sub.lastIndexOf("/") + 1);
          var files = [];
          try {
            files = directory(sub + "/*.*");
          } catch (e) {
            continue;
          }
          for (var j = 0; j < files.length; j++) {
            var f = files[j];
            out.push(base + "/" + f.substr(f.lastIndexOf("/") + 1));
          }
        }
        return out;
      };
      SbbsSounds2.prototype.read = function(rel) {
        try {
          var f = new File(this.dir + rel);
          if (!f.open("rb"))
            return null;
          var d = f.read(f.length);
          f.close();
          return d && d.length ? d : null;
        } catch (e) {
          return null;
        }
      };
      return SbbsSounds2;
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
      art: new SbbsArt(opts.artDir || system.text_dir + "futureland/"),
      sounds: new SbbsSounds(opts.soundDir || js.exec_dir + "sounds/")
    };
  }

  // build/render/cp437.js
  var FULL = "\xDB";
  var UPPER = "\xDF";
  var LOWER = "\xDC";
  var LEFT = "\xDD";
  var RIGHT = "\xDE";
  var SHADE_L = "\xB0";
  var SHADE_M = "\xB1";
  var SHADE_D = "\xB2";
  var DOT = "\xFA";
  var BULLET = "\xF9";
  var SQUARE = "\xFE";
  var TRI_DOWN = "";
  var TRI_RIGHT = "";
  var TRI_LEFT = "";
  var H_LINE = "\xC4";
  var V_LINE = "\xB3";
  var H_DOUBLE = "\xCD";
  var V_DOUBLE = "\xBA";
  var T_LEFT_D = "\xCC";
  var T_RIGHT_D = "\xB9";
  var BL_D = "\xC8";
  var BR_D = "\xBC";
  var BOX_SINGLE = "\xDA\xBF\xC0\xD9\xC4\xB3";
  var BOX_DOUBLE = "\xC9\xBB\xC8\xBC\xCD\xBA";

  // build/render/grid.js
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
      Grid2.prototype.inside = function(x2, y) {
        return x2 >= 0 && y >= 0 && x2 < this.cols && y < this.rows;
      };
      Grid2.prototype.put = function(x2, y, ch, fg, bg) {
        x2 = Math.round(x2);
        y = Math.round(y);
        if (x2 < 0 || y < 0 || x2 >= this.cols || y >= this.rows)
          return;
        var i = y * this.cols + x2;
        this.ch[i] = ch;
        if (fg !== void 0 && fg !== null)
          this.fg[i] = fg;
        if (bg !== void 0 && bg !== null)
          this.bg[i] = bg;
        else if (this.bg[i] < 0)
          this.bg[i] = 0;
        this.layer[i] = this.curLayer;
        this.amb[i] = this.curAmbient ? 1 : 0;
      };
      Grid2.prototype.text = function(x2, y, s, fg, bg) {
        for (var k = 0; k < s.length; k++)
          this.put(x2 + k, y, s.charAt(k), fg, bg);
      };
      Grid2.prototype.center = function(y, s, fg, bg) {
        this.text(Math.floor((this.cols - s.length) / 2), y, s, fg, bg);
      };
      Grid2.prototype.fill = function(x2, y, w, h, ch, fg, bg) {
        for (var j = 0; j < h; j++)
          for (var i = 0; i < w; i++)
            this.put(x2 + i, y + j, ch, fg, bg);
      };
      Grid2.prototype.box = function(x2, y, w, h, fg, bg, dbl) {
        var k = dbl ? BOX_DOUBLE : BOX_SINGLE;
        for (var i = 1; i < w - 1; i++) {
          this.put(x2 + i, y, k.charAt(4), fg, bg);
          this.put(x2 + i, y + h - 1, k.charAt(4), fg, bg);
        }
        for (var j = 1; j < h - 1; j++) {
          this.put(x2, y + j, k.charAt(5), fg, bg);
          this.put(x2 + w - 1, y + j, k.charAt(5), fg, bg);
        }
        this.put(x2, y, k.charAt(0), fg, bg);
        this.put(x2 + w - 1, y, k.charAt(1), fg, bg);
        this.put(x2, y + h - 1, k.charAt(2), fg, bg);
        this.put(x2 + w - 1, y + h - 1, k.charAt(3), fg, bg);
      };
      Grid2.prototype.cell = function(x2, y) {
        var i = y * this.cols + x2;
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
          for (var x2 = 0; x2 < src.cols; x2++) {
            var i = y * src.cols + x2;
            var b = src.bg[i];
            if (b < 0)
              continue;
            var tx = ox + x2, ty = oy + y;
            if (tx < 0 || ty < 0 || tx >= this.cols || ty >= this.rows)
              continue;
            var j = ty * this.cols + tx;
            this.ch[j] = src.ch[i];
            this.fg[j] = src.fg[i];
            this.bg[j] = b;
            this.layer[j] = src.layer[i];
            this.amb[j] = src.amb[i];
          }
      };
      return Grid2;
    })()
  );

  // build/render/palette.js
  var RGB = 16777216;
  function rgb(r, g, b) {
    return RGB | (r & 255) << 16 | (g & 255) << 8 | b & 255;
  }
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
  function mix(a, b, t) {
    var A = toRGB(a), B = toRGB(b);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    return rgb(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
  }
  function hsv(h, s, v) {
    h = (h % 360 + 360) % 360;
    var c = v * s, x2 = c * (1 - Math.abs(h / 60 % 2 - 1)), m = v - c;
    var r = 0, g = 0, b = 0;
    if (h < 60) {
      r = c;
      g = x2;
    } else if (h < 120) {
      r = x2;
      g = c;
    } else if (h < 180) {
      g = c;
      b = x2;
    } else if (h < 240) {
      g = x2;
      b = c;
    } else if (h < 300) {
      r = x2;
      b = c;
    } else {
      r = c;
      b = x2;
    }
    return rgb((r + m) * 255, (g + m) * 255, (b + m) * 255);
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
          for (var x2 = 0; x2 < g.cols; x2++) {
            if (y === g.rows - 1 && x2 === g.cols - 1)
              continue;
            var i = y * g.cols + x2;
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
            if (this.cx !== x2 || this.cy !== y)
              s += "\x1B[" + (y + 1) + ";" + (x2 + 1) + "H";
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
            this.cx = x2 + 1;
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
    var u162 = function(o) {
      return u8(o) | u8(o + 1) << 8;
    };
    var u322 = function(o) {
      return u162(o) | u162(o + 2) << 16;
    };
    var fileSize = u322(90), dataType = u8(94), fileType = u8(95), tinfo1 = u162(96), tinfo2 = u162(98), comments = u8(104), tflags = u8(105);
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
  function stamp(g, x2, y, code, fg, bg) {
    var c = deIce(code, fg, bg);
    g.put(x2, y, String.fromCharCode(c.code), c.fg, c.bg);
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
    var x2 = 0, y = 0, fg = 7, bg = 0, bold = false, blink2 = false, sx = 0, sy = 0, used = 1;
    var attrFg = function() {
      return fg + (bold ? 8 : 0);
    };
    var attrBg = function() {
      return bg + (blink2 ? 8 : 0);
    };
    var i = 0;
    var len = data.length;
    var newline = function() {
      x2 = 0;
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
              blink2 = false;
            }
            for (var k = 0; k < p.length; k++) {
              var v = p[k];
              if (isNaN(v) || v === 0) {
                fg = 7;
                bg = 0;
                bold = false;
                blink2 = false;
              } else if (v === 1)
                bold = true;
              else if (v === 5)
                blink2 = true;
              else if (v === 22)
                bold = false;
              else if (v === 25)
                blink2 = false;
              else if (v >= 30 && v <= 37)
                fg = CGA_TO_ANSI[v - 30];
              else if (v >= 40 && v <= 47)
                bg = CGA_TO_ANSI[v - 40];
              else if (v >= 90 && v <= 97) {
                fg = CGA_TO_ANSI[v - 90];
                bold = true;
              } else if (v >= 100 && v <= 107) {
                bg = CGA_TO_ANSI[v - 100];
                blink2 = true;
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
            x2 = Math.min(cols - 1, x2 + p0);
            break;
          case "D":
            x2 = Math.max(0, x2 - p0);
            break;
          case "H":
          case "f": {
            var r = p0, cc = isNaN(p[1]) ? 1 : p[1];
            y = Math.max(0, r - 1);
            x2 = Math.max(0, cc - 1);
            break;
          }
          case "J":
            if (p0 === 2 || p[0] === 2) {
              g.clear(0);
              x2 = 0;
              y = 0;
            }
            break;
          case "K":
            for (var k = x2; k < cols; k++)
              g.put(k, y, " ", 7, 0);
            break;
          case "s":
            sx = x2;
            sy = y;
            break;
          case "u":
            x2 = sx;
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
        x2 = 0;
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
        x2 = Math.min(cols - 1, (Math.floor(x2 / 8) + 1) * 8);
        continue;
      }
      if (c === 27)
        continue;
      if (x2 >= cols) {
        newline();
        if (y >= rows)
          break;
      }
      stamp(g, x2, y, c, attrFg(), attrBg());
      used = Math.max(used, y + 1);
      x2++;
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
  function probeSize(term, timeoutMs, now) {
    if (!term.ansi())
      return null;
    term.write(SIZE_PROBE);
    return readCpr(term, timeoutMs, now);
  }
  function readCpr(term, timeoutMs, now) {
    var deadline = now() + Math.max(1, timeoutMs);
    var captured = "";
    var pattern = /\x1b\[(\d+);(\d+)R/;
    while (captured.length < 64 && now() < deadline) {
      var remaining = deadline - now();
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

  // build/probe/termprobe.js
  var CONCEAL = "\x1B[0;8;30;40m";
  var QUERIES = "\x1B[>q" + CONCEAL + "\x1B[38;2;1;2;3m\x1BP$qm\x1B\\\x1B[?2;1S\x1B[c";
  var CTDA_QUERY = "\x1B[<c";
  function blank() {
    return { terminal: "", termSeen: false, rqss: "", rqssSeen: false, graphics: false, daSeen: false, da1: "", ctermOK: false, ctermMajor: 0, ctermMinor: 0, ctdaSeen: false, ctda: "", replies: 0, leftover: "", typeName: "" };
  }
  var CTERM_SIG = "67;84;101;114;109";
  function scan(buf) {
    var s = blank();
    var left = "";
    var i = 0;
    while (i < buf.length) {
      if (buf.charCodeAt(i) !== 27) {
        left += buf.charAt(i);
        i++;
        continue;
      }
      if (buf.charAt(i + 1) === "P") {
        var end = buf.indexOf("\x1B\\", i + 2);
        if (end < 0) {
          left += buf.substr(i);
          break;
        }
        var body = buf.substring(i + 2, end);
        if (body.indexOf(">|") === 0) {
          s.terminal = body.substr(2);
          s.termSeen = true;
          s.replies++;
        } else if (body.indexOf("1$r") === 0 || body.indexOf("0$r") === 0) {
          s.rqss = body.substr(3);
          s.rqssSeen = true;
          s.replies++;
        } else
          left += buf.substring(i, end + 2);
        i = end + 2;
        continue;
      }
      if (buf.charAt(i + 1) === "[") {
        var j = i + 2;
        while (j < buf.length && /[0-9;:?<=>]/.test(buf.charAt(j)))
          j++;
        if (j >= buf.length) {
          left += buf.substr(i);
          break;
        }
        var final = buf.charAt(j);
        var params = buf.substring(i + 2, j);
        var prefix = "";
        if (params.length && /[?<=>]/.test(params.charAt(0))) {
          prefix = params.charAt(0);
          params = params.substr(1);
        }
        var matched = true;
        if (final === "c" && (prefix === "?" || prefix === "=" || prefix === "")) {
          s.daSeen = true;
          s.replies++;
          if (prefix === "=" && params.indexOf(CTERM_SIG) === 0) {
            var rest = params.substr(CTERM_SIG.length + 1).split(";");
            s.ctermOK = true;
            s.ctermMajor = parseInt(rest[0] || "0", 10) || 0;
            s.ctermMinor = parseInt(rest[1] || "0", 10) || 0;
          } else if (prefix === "?")
            s.da1 = params;
        } else if (final === "c" && prefix === "<") {
          s.ctdaSeen = true;
          s.ctda = params;
          s.replies++;
        } else if (final === "S" && prefix === "?" && params.indexOf("2;") === 0) {
          s.graphics = params.indexOf("2;0;") === 0;
          s.replies++;
        } else
          matched = false;
        if (!matched)
          left += buf.substring(i, j + 1);
        i = j + 1;
        continue;
      }
      left += buf.charAt(i);
      i++;
    }
    s.leftover = left;
    return s;
  }
  var KNOWN_24BIT = ["iterm", "kitty", "wezterm", "foot", "ghostty", "contour", "alacritty", "mintty", "rio", "windows terminal", "warp", "konsole", "vte", "mlterm", "rxvt-unicode", "zutty", "tabby", "hyper", "terminology"];
  function depthForTerminal(name) {
    var n = name.toLowerCase();
    for (var i = 0; i < KNOWN_24BIT.length; i++)
      if (n.indexOf(KNOWN_24BIT[i]) >= 0)
        return { depth: "true", why: "known 24-bit terminal: " + name };
    if (n.indexOf("xterm(") === 0) {
      var v = parseInt(n.substr(6), 10) || 0;
      return v >= 331 ? { depth: "true", why: "XTerm patch " + v + " renders 24-bit" } : { depth: "256", why: "XTerm patch " + v + " predates 24-bit" };
    }
    return { depth: "16", why: "" };
  }
  function depthForType(name) {
    var n = name.toLowerCase();
    if (n.indexOf("truecolor") >= 0 || n.indexOf("direct") >= 0 || n.indexOf("24bit") >= 0)
      return { depth: "true", why: "terminal type " + name };
    if (n.indexOf("256") >= 0)
      return { depth: "256", why: "terminal type " + name };
    return { depth: "16", why: "" };
  }
  function hasAttr(list, attr) {
    var parts = list.split(";");
    for (var i = 0; i < parts.length; i++)
      if (parts[i] === attr)
        return true;
    return false;
  }
  function decide(s, timeoutMs) {
    var res = { depth: "16", reason: "", sixel: false, sixelReason: "", terminal: s.terminal, cterm: "", ctermMajor: s.ctermMajor, ctermMinor: s.ctermMinor, replies: s.replies };
    if (s.ctermOK)
      res.cterm = s.ctermMajor + "." + s.ctermMinor;
    if (s.ctermOK && !s.ctdaSeen)
      res.sixelReason = "CTerm " + res.cterm + " gave no CTDA reply";
    else if (s.ctermOK) {
      if (hasAttr(s.ctda, "4")) {
        res.sixel = true;
        res.sixelReason = "CTerm CTDA lists pixel operations";
      } else
        res.sixelReason = "CTerm CTDA lacks pixel operations: " + s.ctda;
    } else if (s.da1 && hasAttr(s.da1, "4")) {
      res.sixel = true;
      res.sixelReason = "DA1 lists sixel: ?" + s.da1;
    } else if (s.da1)
      res.sixelReason = "DA1 lacks sixel: ?" + s.da1;
    else
      res.sixelReason = "no DEC DA1 or CTDA reply";
    if (s.rqss.indexOf("38;2") >= 0 || s.rqss.indexOf("38:2") >= 0) {
      res.depth = "true";
      res.reason = "DECRQSS echoed the 24-bit SGR";
      return res;
    }
    if (s.rqss.indexOf("38;5") >= 0 || s.rqss.indexOf("38:5") >= 0) {
      res.depth = "256";
      res.reason = "DECRQSS echoed the 24-bit SGR quantized to 256 colors";
      return res;
    }
    if (s.ctermOK) {
      if (s.ctermMajor >= 1) {
        res.depth = "true";
        res.reason = "CTerm " + res.cterm + " answered Device Attributes";
      } else
        res.reason = "CTerm " + res.cterm + " predates 24-bit color";
      return res;
    }
    if (s.termSeen) {
      var d = depthForTerminal(s.terminal);
      if (d.depth !== "16") {
        res.depth = d.depth;
        res.reason = d.why;
        return res;
      }
    }
    if (s.graphics) {
      res.depth = "true";
      res.reason = "terminal reports sixel graphics geometry (XTSMGRAPHICS)";
      return res;
    }
    if (s.termSeen) {
      res.depth = "256";
      res.reason = "XTVERSION answered by an unlisted terminal: " + s.terminal;
      return res;
    }
    var t = depthForType(s.typeName);
    if (t.depth !== "16") {
      res.depth = t.depth;
      res.reason = t.why;
      return res;
    }
    res.reason = s.daSeen ? "Device Attributes answered without a 24-bit signal" : s.rqssSeen ? "DECRQSS answered without a color SGR" : "no reply within " + timeoutMs + " ms";
    return res;
  }
  function readUntilDA(term, timeoutMs, seed, now) {
    var deadline = now() + Math.max(1, timeoutMs);
    var buf = seed;
    while (buf.length < 2048 && now() < deadline) {
      var remaining = deadline - now();
      var v = term.readByte(Math.max(1, Math.min(50, remaining)));
      if (v < 0)
        continue;
      buf += String.fromCharCode(v & 255);
      if (/\x1b\[[?=<]?[0-9;]*c/.test(buf.substr(seed.length)))
        break;
    }
    return buf;
  }
  function probeColorDepth(term, timeoutMs, now) {
    if (!term.ansi())
      return decide(blank(), timeoutMs);
    term.write(QUERIES);
    var buf = readUntilDA(term, timeoutMs, "", now);
    var sig = scan(buf);
    if (sig.ctermOK) {
      term.write(CTDA_QUERY + "\x1B[c");
      buf = readUntilDA(term, Math.min(timeoutMs, 300), buf, now);
      sig = scan(buf);
    }
    if (sig.leftover)
      term.unget(sig.leftover);
    sig.typeName = term.terminalName();
    return decide(sig, timeoutMs);
  }

  // build/probe/depth3d.js
  var QUERY_3DS = "\x1B_3DS:Query\x1B\\";
  var MAX_TEXT_LAYERS = 16;
  var CTERM_3DBBS = 1332;
  function selectTextLayerSeq(layer) {
    return "\x1B[=" + (layer | 0) + "z";
  }
  function defineTextLayerSeq(layer, depthWorld) {
    var d = depthWorld < 0 ? 0 : depthWorld > 18 ? 18 : depthWorld;
    return "\x1B[=" + (layer | 0) + ";" + Math.round(d * 100) + "*z";
  }
  function supportsTextLayers(v) {
    return !!v && (v.major > 0 || v.minor >= 3);
  }
  function may3dbbs(ctermVersion, probedMinor) {
    return ctermVersion >= CTERM_3DBBS || probedMinor === CTERM_3DBBS - 1e3;
  }
  function probe3d(term, timeoutMs, now) {
    var deadline = now() + Math.max(1, timeoutMs);
    var captured = "";
    var pattern = /\x1b_3DS:Ver;(\d+);(\d+)\x1b\\/;
    term.write(QUERY_3DS);
    while (captured.length < 256 && now() < deadline) {
      var remaining = deadline - now();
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
        return { major: parseInt(m[1], 10), minor: parseInt(m[2], 10) };
      }
    }
    if (captured)
      term.unget(captured);
    return null;
  }
  function depthTableWire(bands, depths, spread, override) {
    var out = "";
    for (var l = 0; l < MAX_TEXT_LAYERS; l++) {
      var band = bands[l - 1];
      var d = 0;
      if (l > 0 && band !== void 0) {
        var frac = depths[band];
        d = spread * (frac === void 0 ? 0 : frac);
        if (override && override[band] !== void 0)
          d = override[band];
      }
      out += defineTextLayerSeq(l, d);
    }
    return out;
  }

  // build/audio/ambient.js
  var AMBIENT_RATE = 11025;
  var TWO_PI = Math.PI * 2;
  function pingAt(p, i) {
    var dt = (i - p.at) / AMBIENT_RATE;
    if (dt < 0)
      return 0;
    var env = Math.exp(-dt / p.tau);
    if (env < 2e-3)
      return 0;
    var s = Math.sin(TWO_PI * p.f * dt);
    return (p.w === "sq" ? (s >= 0 ? 1 : -1) * 0.6 : s) * env * p.amp;
  }
  function pings(list, i) {
    var v = 0;
    for (var k = list.length - 1; k >= 0; k--) {
      var p = list[k];
      if (i > p.at && (i - p.at) / AMBIENT_RATE > p.tau * 6.5) {
        list.splice(k, 1);
        continue;
      }
      v += pingAt(p, i);
    }
    return v;
  }
  function times(rng, seconds, count, gap) {
    var out = [];
    for (var tries = 0; tries < count * 10 && out.length < count; tries++) {
      var t = 0.1 + rng() * (seconds - 0.4);
      var ok = true;
      for (var i = 0; i < out.length; i++)
        if (Math.abs(out[i] - t) < gap) {
          ok = false;
          break;
        }
      if (ok)
        out.push(t);
    }
    out.sort(function(a, b) {
      return a - b;
    });
    return out;
  }
  function sine(hz, i) {
    return Math.sin(TWO_PI * hz * i / AMBIENT_RATE);
  }
  function ambientWav(kind, seconds, rng) {
    var n = Math.floor(AMBIENT_RATE * seconds);
    var R3 = AMBIENT_RATE;
    var out = "";
    var lp = 0, lp2 = 0, brown = 0;
    var live = [];
    var queued = [];
    var queue = function(t2, f2, tau, amp, w) {
      queued.push({ at: Math.floor(t2 * R3), f: f2, tau: tau, amp: amp, w: w });
    };
    var PENT = [523, 587, 659, 784, 880, 1046, 1174];
    if (kind === "hum") {
      var ts = times(rng, seconds, 3, 0.3);
      for (var k = 0; k < ts.length; k++)
        queue(ts[k], 3e3 + rng() * 2e3, 4e-3, 0.5);
    }
    if (kind === "fans") {
      var ts = times(rng, seconds, 2, 0.6);
      for (var k = 0; k < ts.length; k++)
        for (var j = 0; j < 4; j++)
          queue(ts[k] + j * 0.03, 2400, 3e-3, 0.35);
    }
    if (kind === "street") {
      var ts = times(rng, seconds, 1, 1);
      for (var k = 0; k < ts.length; k++) {
        queue(ts[k], 349, 0.25, 0.08);
        queue(ts[k], 440, 0.25, 0.06);
      }
    }
    if (kind === "hall") {
      var ts = times(rng, seconds, Math.max(1, Math.round(seconds / 1.4)), 0.9);
      for (var k = 0; k < ts.length; k++) {
        var c = 6 + Math.floor(rng() * 5);
        for (var j = 0; j < c; j++)
          queue(ts[k] + j * 0.028, 1800 + rng() * 600, 4e-3, 0.4);
      }
    }
    if (kind === "vault") {
      for (var t = 0.5; t < seconds; t += 1)
        queue(t, 2200, 0.025, 0.3);
    }
    if (kind === "arcade") {
      var ts = times(rng, seconds, Math.round(seconds * 1.5), 0.25);
      for (var k = 0; k < ts.length; k++) {
        var f = PENT[Math.floor(rng() * PENT.length)];
        queue(ts[k], f, 0.05, 0.14, "sq");
        if (rng() < 0.5)
          queue(ts[k] + 0.07, f * 1.5, 0.05, 0.12, "sq");
      }
    }
    if (kind === "machine") {
      var ts = times(rng, seconds, Math.round(seconds * 1.2), 0.3);
      for (var k = 0; k < ts.length; k++)
        queue(ts[k], 1200 + rng() * 2e3, 3e-3, 0.45);
      for (var t = 1; t < seconds; t += 2) {
        queue(t, 220, 0.02, 0.2, "sq");
        queue(t + 0.05, 330, 0.02, 0.2, "sq");
      }
    }
    if (kind === "space") {
      var ts = times(rng, seconds, Math.round(seconds * 0.75), 0.5);
      for (var k = 0; k < ts.length; k++)
        queue(ts[k], rng() < 0.3 ? 2600 : 1800, 0.09, 0.22);
    }
    if (kind === "water") {
      var ts = times(rng, seconds, Math.round(seconds * 0.9), 0.35);
      for (var k = 0; k < ts.length; k++)
        queue(ts[k], 1400 + rng() * 1200, 0.06, 0.35);
    }
    if (kind === "rain") {
      var ts = times(rng, seconds, 1, 1);
      for (var k = 0; k < ts.length; k++)
        queue(ts[k], 55, 0.9, 1e-3);
    }
    if (kind === "sea") {
      var ts = times(rng, seconds, 1, 1);
      for (var k = 0; k < ts.length; k++) {
        queue(ts[k], 1500, 0.08, 0.1);
        queue(ts[k] + 0.12, 1700, 0.1, 0.08);
      }
    }
    if (kind === "office") {
      var ts = times(rng, seconds, Math.round(seconds * 4), 0.08);
      for (var k = 0; k < ts.length; k++)
        queue(ts[k], 1800 + rng() * 900, 3e-3, 0.25);
    }
    if (kind === "platform") {
      var ts = times(rng, seconds, 1, 1);
      for (var k = 0; k < ts.length; k++) {
        queue(ts[k], 880, 0.25, 0.06);
        queue(ts[k] + 0.3, 660, 0.3, 0.06);
      }
    }
    if (kind === "darkroom") {
      var t = 0.2;
      while (t < seconds - 0.1) {
        queue(t, 1100 + rng() * 800, 0.05, 0.35);
        queue(t + 0.03, 2400, 0.02, 0.15);
        t += 0.7 + rng() * 0.6;
      }
    }
    if (kind === "fire") {
      var ts = times(rng, seconds, Math.round(seconds * 7), 0.04);
      for (var k = 0; k < ts.length; k++)
        queue(ts[k], 2500 + rng() * 2500, 2e-3 + rng() * 4e-3, 0.3 + rng() * 0.5, "sq");
    }
    if (kind === "storm") {
      var ts = times(rng, seconds, 1, 1);
      for (var k = 0; k < ts.length; k++)
        queue(ts[k], 50, 0.9, 1e-3);
    }
    if (kind === "newsroom") {
      var ts = times(rng, seconds, Math.round(seconds * 24), 0.02);
      for (var k = 0; k < ts.length; k++)
        queue(ts[k], 1500 + rng() * 1800, 2e-3, 0.25 + rng() * 0.2);
    }
    queued.sort(function(a, b) {
      return a.at - b.at;
    });
    var nextQueued = 0;
    var thunderAt = (kind === "rain" || kind === "storm") && queued.length ? queued[0].at : -1;
    var cricketAt = kind === "water" ? Math.floor(rng() * n * 0.5) : -1;
    for (var i = 0; i < n; i++) {
      while (nextQueued < queued.length && queued[nextQueued].at <= i)
        live.push(queued[nextQueued++]);
      var white = rng() * 2 - 1;
      var t = i / R3;
      var v = 0;
      switch (kind) {
        case "hum":
          lp += (white - lp) * 0.05;
          v = sine(60, i) * 0.22 + sine(120, i) * 0.07 + lp * 0.12 + pings(live, i);
          break;
        case "fans":
          lp += (white - lp) * 0.12;
          v = lp * (0.62 + 0.18 * sine(0.7, i)) * 0.9 + pings(live, i);
          break;
        case "street":
          brown += (white - brown) * 0.02;
          lp += (white - lp) * 0.08;
          v = brown * 5 * (0.55 + 0.45 * sine(0.15, i)) + lp * 0.06 + pings(live, i);
          break;
        case "hall":
          lp += (white - lp) * 0.08;
          lp2 += (white - lp2) * 2e-3;
          v = lp * (0.3 + lp2 * 6) * 0.6 + pings(live, i);
          break;
        case "vault":
          lp += (white - lp) * 0.03;
          v = sine(41, i) * 0.2 + sine(41.6, i) * 0.18 + lp * 0.5 * 0.1 + pings(live, i);
          break;
        case "hiss": {
          lp += (white - lp) * 0.6;
          var bleed = Math.max(0, sine(0.1, i)) * 0.06;
          v = lp * 0.25 * (0.85 + 0.15 * sine(0.3, i)) + Math.sin(TWO_PI * (440 + 30 * sine(2, i)) * t) * bleed;
          break;
        }
        case "arcade":
          lp += (white - lp) * 0.08;
          v = (sine(100, i) >= 0 ? 1 : -1) * 0.05 + lp * 0.08 + pings(live, i);
          break;
        case "machine":
          lp += (white - lp) * 0.2;
          v = lp * 0.4 + sine(50, i) * 0.06 + pings(live, i);
          break;
        case "space":
          v = (sine(110, i) * 0.22 + sine(110.7, i) * 0.2) * (0.8 + 0.2 * sine(0.08, i)) + sine(165, i) * 0.06 * Math.max(0, sine(0.05, i)) + pings(live, i);
          break;
        case "water": {
          lp += (white - lp) * 0.04;
          lp2 += (lp - lp2) * 0.02;
          var swell = 0.6 + 0.4 * sine(0.3, i);
          var cricket = 0;
          if (cricketAt >= 0 && i >= cricketAt && i < cricketAt + R3 * 1.2)
            cricket = sine(4200, i) * Math.max(0, sine(30, i)) * 0.07;
          v = lp2 * 6 * swell + cricket + pings(live, i);
          break;
        }
        case "rain": {
          lp += (white - lp) * 0.25;
          v = lp * 0.5;
          if (rng() < 4e-3)
            v += (rng() - 0.5) * 1.2;
          brown += (white - brown) * 0.015;
          if (thunderAt >= 0 && i >= thunderAt) {
            var dt = (i - thunderAt) / R3;
            if (dt < 1.4)
              v += brown * 10 * Math.sin(Math.PI * dt / 1.4);
          }
          var flicker = sine(0.9, i) > 0.7 ? 0.3 : 1;
          v += sine(120, i) * 0.05 * flicker;
          break;
        }
        case "sea": {
          brown += (white - brown) * 0.03;
          lp += (white - lp) * 0.3;
          var swell = 0.35 + 0.65 * Math.max(0, sine(0.25, i));
          v = brown * 6 * swell + lp * 0.12 * swell + pings(live, i);
          break;
        }
        case "office":
          lp += (white - lp) * 0.06;
          v = lp * 0.35 + sine(60, i) * 0.04 + pings(live, i);
          break;
        case "cinema": {
          lp += (white - lp) * 0.5;
          var sprocket = sine(24, i) > 0.6 ? 1 : 0.25;
          var cricket = sine(4200, i) * Math.max(0, sine(28, i)) * (0.5 + 0.5 * sine(0.4, i)) * 0.07;
          v = lp * 0.08 * sprocket + sine(48, i) * 0.05 + cricket;
          break;
        }
        case "platform": {
          lp += (white - lp) * 0.07;
          lp2 += (white - lp2) * 3e-3;
          brown += (white - brown) * 0.02;
          var far = Math.max(0, sine(0.12, i));
          v = lp * (0.25 + lp2 * 4) * 0.5 + brown * 5 * far * 0.6 + pings(live, i);
          break;
        }
        case "darkroom":
          lp += (white - lp) * 0.1;
          v = lp * 0.18 + sine(50, i) * 0.07 + sine(100, i) * 0.03 + pings(live, i);
          break;
        case "fire":
          brown += (white - brown) * 0.04;
          lp += (white - lp) * 0.25;
          v = brown * 5 * (0.7 + 0.3 * sine(0.5, i)) + lp * 0.1 + pings(live, i);
          break;
        case "storm": {
          lp += (white - lp) * 0.3;
          brown += (white - brown) * 0.012;
          var gust = 0.5 + 0.5 * sine(0.2, i) * sine(0.33, i);
          v = lp * 0.35 + brown * 12 * gust;
          if (thunderAt >= 0 && i >= thunderAt) {
            var dt = (i - thunderAt) / R3;
            if (dt < 1.6)
              v += brown * 10 * Math.sin(Math.PI * dt / 1.6);
          }
          break;
        }
        case "newsroom":
          lp += (white - lp) * 0.15;
          v = lp * 0.12 + sine(100, i) * 0.06 + pings(live, i);
          break;
        default:
          break;
      }
      var edge = Math.min(i, n - 1 - i);
      if (edge < 400)
        v *= edge / 400;
      out += sample8(v);
    }
    return wavHeader(out.length, AMBIENT_RATE) + out;
  }
  function sample8(v) {
    var s = Math.round(128 + v * 100);
    s = s < 0 ? 0 : s > 255 ? 255 : s;
    return String.fromCharCode(s);
  }

  // build/audio/apc.js
  var APC = "\x1B_SyncTERM:";
  var ST = "\x1B\\";
  var FX_CHANNEL = 2;
  var AMBIENT_CHANNEL = 3;
  var FX_SLOT = 2;
  var AMBIENT_SLOT = 3;
  var PROBE_SLOT = 0;
  var FILE_SLOT = 4;
  function apcFeatureQuery() {
    return APC + "Q;libsndfile" + ST;
  }
  function apcCacheList(glob) {
    return APC + "C;L;" + glob + ST;
  }
  function apcStore(name, base642) {
    return APC + "C;S;" + name + ";" + base642 + ST;
  }
  function apcLoad(slot, name) {
    return APC + "A;Load;S=" + slot + ";" + name + ST;
  }
  function apcSynth(slot, t) {
    return APC + "A;Synth;S=" + slot + ";W=" + t.w + ";F=" + Math.round(t.f) + ";T=" + Math.round(t.ms) + ST;
  }
  function apcQueue(ch, slot, loop) {
    return APC + "A;Queue;C=" + ch + ";S=" + slot + (loop ? ";L" : "") + ST;
  }
  function apcFlush(ch) {
    return APC + "A;Flush;C=" + ch + ST;
  }
  function apcVolume(ch, percent) {
    return APC + "A;Volume;C=" + ch + ";V=" + Math.max(0, Math.min(100, Math.round(percent))) + ST;
  }
  function apcUpdate(ch) {
    return APC + "A;Update;C=" + ch + ST;
  }
  function tonesWire(tones) {
    var s = apcFlush(FX_CHANNEL);
    for (var i = 0; i < tones.length; i++)
      s += apcSynth(FX_SLOT, tones[i]) + apcQueue(FX_CHANNEL, FX_SLOT);
    return s;
  }
  function u16(v) {
    return String.fromCharCode(v & 255, v >> 8 & 255);
  }
  function u32(v) {
    return String.fromCharCode(v & 255, v >> 8 & 255, v >> 16 & 255, v >>> 24 & 255);
  }
  function wavSeconds(data) {
    if (data.length < 44 || data.substr(0, 4) !== "RIFF" || data.substr(8, 4) !== "WAVE")
      return 0;
    var u322 = function(at2) {
      return (data.charCodeAt(at2) | data.charCodeAt(at2 + 1) << 8 | data.charCodeAt(at2 + 2) << 16) + data.charCodeAt(at2 + 3) * 16777216;
    };
    var byteRate = 0, dataBytes = 0;
    for (var at = 12; at + 8 <= data.length; ) {
      var id = data.substr(at, 4), size = u322(at + 4);
      if (id === "fmt " && size >= 16)
        byteRate = u322(at + 16);
      if (id === "data") {
        dataBytes = Math.min(size, data.length - at - 8);
        break;
      }
      at += 8 + size + (size & 1);
    }
    return byteRate > 0 && dataBytes > 0 ? dataBytes / byteRate : 0;
  }
  function wavHeader(dataBytes, rate) {
    return "RIFF" + u32(36 + dataBytes) + "WAVEfmt " + u32(16) + u16(1) + u16(1) + u32(rate) + u32(rate) + u16(1) + u16(8) + "data" + u32(dataBytes);
  }
  function silentWav() {
    var n = Math.floor(AMBIENT_RATE * 0.06);
    var out = "";
    for (var i = 0; i < n; i++)
      out += "\x80";
    return wavHeader(n, AMBIENT_RATE) + out;
  }
  function base64(bytes) {
    var T = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    var out = "";
    for (var i = 0; i < bytes.length; i += 3) {
      var a = bytes.charCodeAt(i) & 255, b = i + 1 < bytes.length ? bytes.charCodeAt(i + 1) & 255 : 0, c = i + 2 < bytes.length ? bytes.charCodeAt(i + 2) & 255 : 0;
      var trip = a << 16 | b << 8 | c;
      out += T.charAt(trip >> 18 & 63) + T.charAt(trip >> 12 & 63) + (i + 1 < bytes.length ? T.charAt(trip >> 6 & 63) : "=") + (i + 2 < bytes.length ? T.charAt(trip & 63) : "=");
    }
    return out;
  }
  function note(semisFromC4) {
    return 261.63 * Math.pow(2, semisFromC4 / 12);
  }
  var DEFAULT_SOUNDS = {
    key: [{ w: "SQ", f: 1400, ms: 10 }],
    back: [{ w: "SQ", f: 900, ms: 10 }],
    found: [{ w: "SIN", f: note(0), ms: 60 }, { w: "SIN", f: note(7), ms: 90 }],
    notfound: [{ w: "SAW", f: 220, ms: 70 }, { w: "SAW", f: 180, ms: 110 }],
    badpass: [{ w: "SAW", f: 110, ms: 180 }],
    locked: [{ w: "SAW", f: 110, ms: 120 }, { w: "SILENCE", f: 100, ms: 60 }, { w: "SAW", f: 90, ms: 220 }],
    success: [{ w: "SIN", f: note(0), ms: 90 }, { w: "SIN", f: note(4), ms: 90 }, { w: "SIN", f: note(7), ms: 140 }, { w: "SIN", f: note(12), ms: 260 }],
    panel: [{ w: "SIN", f: 880, ms: 30 }],
    panelclose: [{ w: "SIN", f: 660, ms: 30 }],
    invalid: [{ w: "SQ", f: 200, ms: 90 }],
    accepted: [{ w: "SIN", f: note(7), ms: 60 }, { w: "SIN", f: note(12), ms: 120 }],
    sent: [{ w: "SIN", f: note(12), ms: 50 }, { w: "SIN", f: note(19), ms: 110 }],
    new: [{ w: "SIN", f: note(5), ms: 80 }, { w: "SIN", f: note(9), ms: 80 }, { w: "SIN", f: note(12), ms: 160 }]
  };

  // build/audio/fx.js
  var R = AMBIENT_RATE;
  var DTMF = [[941, 1336], [697, 1209], [697, 1336], [697, 1477], [770, 1209], [770, 1336], [770, 1477], [852, 1209], [852, 1336], [852, 1477]];
  function between(t, a, b) {
    return t >= a && t < b;
  }
  function ramp(t, a, b) {
    return t <= a ? 0 : t >= b ? 1 : (t - a) / (b - a);
  }
  function fxWav(kind, rng) {
    var live = [];
    var q = [];
    var ping = function(t2, f2, tau, amp, w) {
      q.push({ at: Math.floor(t2 * R), f: f2, tau: tau, amp: amp, w: w });
    };
    var seconds = 2;
    var digits = [];
    switch (kind) {
      case "modem":
        seconds = 3.3;
        for (var d = 0; d < 7; d++)
          digits.push(Math.floor(rng() * 10));
        break;
      case "post":
        seconds = 2.1;
        ping(0.3, 2400, 3e-3, 0.4);
        ping(0.34, 2400, 3e-3, 0.4);
        ping(0.37, 2200, 3e-3, 0.3);
        ping(0.95, 2400, 3e-3, 0.35);
        break;
      case "door":
        seconds = 1.7;
        ping(1.35, 3e3, 4e-3, 0.5);
        break;
      case "flapboard": {
        seconds = 1.9;
        for (var t = 0.05; t < 1.1; t += 0.025)
          if (rng() < 1 - t * 0.55)
            ping(t, 1500 + rng() * 1200, 4e-3, 0.2 + rng() * 0.3);
        ping(1.2, 1046, 0.18, 0.35);
        ping(1.42, 880, 0.18, 0.33);
        ping(1.64, 698, 0.25, 0.3);
        break;
      }
      case "vaultdoor": {
        seconds = 2.7;
        var t = 0.02, gap = 0.11;
        while (t < 1.2) {
          ping(t, 1800 + rng() * 400, 4e-3, 0.35);
          t += gap;
          gap = t < 0.6 ? Math.max(0.03, gap * 0.82) : gap * 1.25;
        }
        for (var k = 0; k < 3; k++) {
          var at = 1.3 + k * 0.2;
          ping(at, 180, 0.03, 0.5, "sq");
          ping(at, 2200, 0.05, 0.3);
        }
        break;
      }
      case "tuning":
        seconds = 2.4;
        ping(0.5, 660, 0.06, 0.12);
        ping(1.1, 880, 0.05, 0.1);
        break;
      case "coin":
        seconds = 1.5;
        ping(0, 2600, 0.03, 0.5);
        ping(0.18, 2600, 0.025, 0.35);
        ping(0.3, 2600, 0.02, 0.25);
        ping(0.38, 2600, 0.015, 0.18);
        for (var t = 0.45; t < 0.7; t += 0.02)
          ping(t, 2e3 + rng() * 1500, 3e-3, 0.2);
        ping(0.9, 1318, 0.06, 0.3, "sq");
        ping(0.98, 1760, 0.14, 0.3, "sq");
        break;
      case "rackpower":
        seconds = 2.2;
        ping(0, 1500, 4e-3, 0.6);
        ping(5e-3, 90, 0.03, 0.5);
        ping(1.75, 880, 0.1, 0.25, "sq");
        break;
      case "launch":
        seconds = 2.6;
        break;
      case "splash":
        seconds = 1.8;
        ping(0.6, 2200, 0.06, 0.3);
        ping(0.95, 1800, 0.06, 0.3);
        ping(1.3, 2600, 0.06, 0.28);
        break;
      case "neonflicker":
        seconds = 2;
        break;
      case "foghorn":
        seconds = 2.6;
        break;
      case "dialring": {
        seconds = 2.8;
        for (var t = 0.05; t < 0.5; t += 0.045)
          ping(t, 2400, 3e-3, 0.3);
        for (var t = 0.65; t < 1.25; t += 0.1)
          ping(t, 1800, 4e-3, 0.45);
        break;
      }
      case "projector":
        seconds = 2.4;
        for (var t = 0.9; t < 2.4; t += 1 / 24)
          ping(t, 2200 + rng() * 600, 3e-3, 0.12 + 0.18 * ramp(t, 0.9, 1.8));
        break;
      case "arrival":
        seconds = 2.2;
        ping(0.05, 784, 0.3, 0.35);
        ping(0.35, 659, 0.3, 0.33);
        ping(0.65, 523, 0.45, 0.3);
        break;
      case "shutter":
        seconds = 1.1;
        ping(0.02, 3200, 4e-3, 0.6);
        ping(0.03, 900, 0.01, 0.4, "sq");
        ping(0.3, 3400, 4e-3, 0.5);
        ping(0.31, 700, 0.01, 0.35, "sq");
        break;
      case "match":
        seconds = 1.8;
        for (var t = 0.7; t < 1.8; t += 0.07)
          if (rng() < 0.6)
            ping(t, 3e3 + rng() * 2e3, 3e-3, 0.15 + rng() * 0.2, "sq");
        break;
      case "thunder":
        seconds = 3.2;
        break;
      case "teletype": {
        seconds = 2.1;
        for (var t = 0.05; t < 1.3; t += 0.08)
          ping(t, 1800 + rng() * 1200, 3e-3, 0.45, "sq");
        ping(1.55, 2637, 0.3, 0.4);
        break;
      }
      default:
        break;
    }
    q.sort(function(a, b) {
      return a.at - b.at;
    });
    var gate = [];
    if (kind === "neonflicker") {
      var on = false;
      for (var t = 0; t < 1.1; t += 0.04) {
        if (rng() < 0.45)
          on = !on;
        gate.push(on);
      }
    }
    var n = Math.floor(R * seconds);
    var out = "", next = 0, lp = 0, lp2 = 0, brown = 0, lpCoef = 0.5;
    for (var i = 0; i < n; i++) {
      while (next < q.length && q[next].at <= i)
        live.push(q[next++]);
      var t = i / R, white = rng() * 2 - 1;
      var v = 0;
      switch (kind) {
        case "modem": {
          if (between(t, 0, 0.35))
            v = (sine(350, i) + sine(440, i)) * 0.18;
          else if (between(t, 0.45, 1.5)) {
            var k = Math.floor((t - 0.45) / 0.15), ph = (t - 0.45) % 0.15;
            if (k < digits.length && ph < 0.09) {
              var d = DTMF[digits[k]];
              v = (sine(d[0], i) + sine(d[1], i)) * 0.2;
            }
          } else if (between(t, 1.6, 2.1))
            v = sine(2100, i) * 0.28 * (Math.floor(t * 2.2) % 2 === 0 ? 1 : -1);
          else if (between(t, 2.1, 2.8)) {
            var step = Math.floor((t - 2.1) / 0.035) % 2;
            lp += (white - lp) * 0.5;
            v = (step ? sine(1200, i) : sine(2250, i)) * 0.22 + lp * 0.12 + sine(600, i) * 0.06;
          } else if (between(t, 2.8, 3.3)) {
            lp += (white - lp) * 0.35;
            v = lp * 0.4 * (1 - ramp(t, 3, 3.3));
          }
          break;
        }
        case "post":
          lp += (white - lp) * 0.12;
          v = lp * 0.5 * ramp(t, 0, 1.2) * (0.8 + 0.2 * sine(5 * ramp(t, 0, 1.2), i));
          if (between(t, 1.3, 1.46))
            v += (sine(1e3, i) >= 0 ? 1 : -1) * 0.25;
          v += pings(live, i);
          break;
        case "door": {
          if (t < 0.95) {
            var f = 160 - 50 * ramp(t, 0, 0.9) + 15 * sine(6, i);
            var ph = f * t % 1;
            lp += (white - lp) * 0.3;
            v = (ph * 2 - 1) * 0.22 * ramp(t, 0, 0.5) + lp * 0.08 * ramp(t, 0, 0.3);
          }
          if (t >= 0.95) {
            brown += (white - brown) * 0.05;
            v = brown * 7 * Math.exp(-(t - 0.95) / 0.18);
          }
          v += pings(live, i);
          break;
        }
        case "flapboard":
          lp += (white - lp) * 0.06;
          v = lp * 0.12 + pings(live, i);
          break;
        case "vaultdoor":
          if (t >= 1.8) {
            brown += (white - brown) * 0.02;
            v = brown * 8 * Math.sin(Math.PI * ramp(t, 1.8, 2.7));
          }
          v += sine(41, i) * 0.08 + pings(live, i);
          break;
        case "tuning": {
          lp += (white - lp) * 0.6;
          var settle = ramp(t, 1.6, 2);
          v = lp * (0.28 - 0.18 * settle);
          if (t < 1.7) {
            var f = 2200 - 2050 * ramp(t, 0, 1.6);
            v += Math.sin(TWO_PI * f * t) * 0.15 * (1 - ramp(t, 1.4, 1.7));
          }
          v += pings(live, i);
          break;
        }
        case "coin":
          v = pings(live, i);
          break;
        case "rackpower": {
          lp += (white - lp) * 0.2;
          v = lp * 0.45 * ramp(t, 0.1, 1.5);
          if (between(t, 0.2, 1.6)) {
            var f = 60 + 180 * ramp(t, 0.2, 1.6);
            v += Math.sin(TWO_PI * f * t) * 0.12;
          }
          v += pings(live, i);
          break;
        }
        case "launch": {
          brown += (white - brown) * 0.015;
          v = brown * 9 * Math.sin(Math.PI * Math.min(1, t / 2)) * 0.9;
          lp += (white - lp) * 0.5;
          v += lp * 0.04;
          for (var k = 0; k < 3; k++) {
            var at = 1.9 + k * 0.2;
            if (between(t, at, at + 0.06))
              v += Math.sin(TWO_PI * (800 + 1600 * (t - at) / 0.06) * (t - at)) * 0.25;
          }
          break;
        }
        case "splash": {
          lpCoef = 0.9 - 0.8 * ramp(t, 0, 0.5);
          lp += (white - lp) * lpCoef;
          v = lp * 0.6 * Math.exp(-t / 0.25);
          lp2 += (lp - lp2) * 0.02;
          v += lp2 * 3 * ramp(t, 0.3, 1);
          v += pings(live, i);
          break;
        }
        case "neonflicker": {
          var on = t < 1.1 ? !!gate[Math.min(gate.length - 1, Math.floor(t / 0.04))] : true;
          var buzz = (sine(120, i) + sine(240, i) * 0.5 + sine(360, i) * 0.3) * 0.2;
          v = on ? buzz * (t < 1.1 ? 1 : 0.6 + 0.4 * ramp(t, 1.1, 1.5)) : 0;
          if (t < 1.1 && rng() < 0.01)
            v += (rng() - 0.5) * 0.8;
          break;
        }
        case "foghorn": {
          var env = ramp(t, 0.1, 0.5) * (1 - ramp(t, 1.9, 2.5));
          var vib = 1 + 4e-3 * sine(5, i);
          v = (Math.sin(TWO_PI * 110 * vib * t) * 0.3 + Math.sin(TWO_PI * 165 * vib * t) * 0.16 + Math.sin(TWO_PI * 220 * t) * 0.06) * env;
          brown += (white - brown) * 0.03;
          v += brown * 3;
          break;
        }
        case "dialring": {
          v = pings(live, i);
          if (between(t, 1.5, 2.1) || between(t, 2.3, 2.8))
            v += (sine(440, i) + sine(480, i)) * 0.16;
          break;
        }
        case "projector": {
          lp += (white - lp) * 0.5;
          var speed = ramp(t, 0, 1.4);
          var motor = Math.sin(TWO_PI * (20 + 40 * speed) * t);
          v = motor * 0.12 * speed + lp * 0.06 * speed + pings(live, i);
          break;
        }
        case "arrival": {
          v = pings(live, i);
          if (t >= 1) {
            lp += (white - lp) * 0.4;
            v += lp * 0.35 * Math.exp(-(t - 1) / 0.5);
          }
          break;
        }
        case "shutter": {
          v = pings(live, i);
          if (between(t, 0.06, 0.28)) {
            lp += (white - lp) * 0.3;
            v += lp * 0.06;
          }
          break;
        }
        case "match": {
          if (t < 0.25) {
            lp += (white - lp) * 0.85;
            v = lp * 0.5 * ramp(t, 0, 0.2);
          } else if (t < 0.75) {
            lp += (white - lp) * 0.12;
            v = lp * 0.9 * Math.sin(Math.PI * ramp(t, 0.25, 0.75));
          } else {
            brown += (white - brown) * 0.05;
            v = brown * 4;
          }
          v += pings(live, i);
          break;
        }
        case "thunder": {
          if (between(t, 0.1, 0.16))
            v = white * 0.9 * (1 - ramp(t, 0.1, 0.16));
          brown += (white - brown) * 0.01;
          var roll = ramp(t, 0.12, 0.6) * (1 - ramp(t, 1.6, 3.2)) * (0.7 + 0.3 * sine(2.3, i) * sine(1.1, i));
          v += brown * 14 * roll;
          break;
        }
        case "teletype": {
          v = pings(live, i) + sine(100, i) * 0.04;
          if (between(t, 1.35, 1.5)) {
            lp += (white - lp) * 0.6;
            v += lp * 0.3;
          }
          break;
        }
        default:
          break;
      }
      var edge = Math.min(i, n - 1 - i);
      if (edge < 200)
        v *= edge / 200;
      out += sample8(v);
    }
    return wavHeader(out.length, R) + out;
  }

  // build/audio/tunes.js
  var R2 = AMBIENT_RATE;
  var SEMI = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
  function freqOf(tok) {
    var m = /^([a-g])(#|b)?(\d)$/.exec(tok);
    if (!m)
      return null;
    var midi = SEMI[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + (parseInt(m[3], 10) + 1) * 12;
    return 440 * Math.pow(2, (midi - 69) / 12);
  }
  function parseNotes(notes, sxSamples) {
    var out = [];
    var toks = notes.replace(/\s+/g, " ").replace(/^ | $/g, "").split(" ");
    var len = 4, at = 0;
    for (var i = 0; i < toks.length; i++) {
      var tok = toks[i];
      if (!tok)
        continue;
      var slash = tok.indexOf("/");
      var name = slash >= 0 ? tok.substr(0, slash) : tok;
      if (slash >= 0)
        len = Math.max(1, parseInt(tok.substr(slash + 1), 10) || len);
      var f = freqOf(name);
      out.push({ at: Math.floor(at * sxSamples), len: Math.floor(len * sxSamples), freq: f || 0, drum: f || name === "r" ? "" : name });
      at += len;
    }
    return { events: out, sixteenths: at };
  }
  function osc(wave, ph) {
    switch (wave) {
      case "sq":
        return ph < 0.5 ? 1 : -1;
      case "sq25":
        return ph < 0.25 ? 0.75 : -0.25;
      case "tri":
        return 1 - 4 * Math.abs(ph - 0.5);
      case "saw":
        return 2 * ph - 1;
      default:
        return 0;
    }
  }
  function tuneWav(tune, rng) {
    var sx = R2 * 60 / tune.bpm / 4;
    var voices = tune.voices.map(function(v) {
      return { v: v, p: parseNotes(v.notes, sx), i: 0, ph: 0, lp: 0 };
    });
    var total = 0;
    for (var k = 0; k < voices.length; k++)
      total = Math.max(total, voices[k].p.sixteenths);
    var n = Math.floor(total * sx);
    var out = "";
    for (var i = 0; i < n; i++) {
      var mix2 = 0;
      for (var k = 0; k < voices.length; k++) {
        var vc = voices[k];
        var evs = vc.p.events;
        while (vc.i < evs.length && i >= evs[vc.i].at + evs[vc.i].len)
          vc.i++;
        var ev = evs[vc.i];
        if (!ev || i < ev.at)
          continue;
        var pos = (i - ev.at) / R2, gate = ev.len / R2 * 0.9;
        if (pos >= gate)
          continue;
        var env = Math.min(1, pos / 4e-3) * Math.min(1, (gate - pos) / 8e-3);
        if (vc.v.decay)
          env *= Math.exp(-pos / vc.v.decay);
        var s = 0;
        if (vc.v.wave === "noise") {
          var white = rng() * 2 - 1;
          if (ev.drum === "k") {
            s = Math.sin(2 * Math.PI * (40 + 110 * Math.exp(-pos / 0.04)) * pos) * Math.exp(-pos / 0.1) * 1.4 + white * Math.exp(-pos / 0.01) * 0.5;
          } else if (ev.drum === "s") {
            vc.lp += (white - vc.lp) * 0.5;
            s = vc.lp * Math.exp(-pos / 0.08) * 1.2 + Math.sin(2 * Math.PI * 180 * pos) * Math.exp(-pos / 0.03) * 0.5;
          } else if (ev.drum === "h") {
            s = white * Math.exp(-pos / 0.025) * 0.5;
          } else
            continue;
          env = 1;
        } else {
          vc.ph += ev.freq / R2;
          if (vc.ph >= 1)
            vc.ph -= 1;
          s = osc(vc.v.wave, vc.ph);
        }
        mix2 += s * env * vc.v.gain;
      }
      mix2 = mix2 / (1 + Math.abs(mix2) * 0.25);
      var edge = Math.min(i, n - 1 - i);
      if (edge < 60)
        mix2 *= edge / 60;
      out += sample8(mix2);
    }
    return wavHeader(out.length, R2) + out;
  }
  function x(bar, n) {
    var s = "";
    for (var i = 0; i < n; i++)
      s += " " + bar;
    return s + " ";
  }
  function pump(lo, hi) {
    return x(lo + "/2 " + hi + "/2", 4);
  }
  var ROCK = x("k/2 h/2 s/2 h/2", 2);
  var FOUR = x("k/2 h/2 s/2 h/2 k/2 h/2 s/2 h/2", 1);
  var TUNES = {
    // Cold Start: a boot-up riff
    fans: { bpm: 160, voices: [
      { wave: "sq", gain: 0.28, decay: 0.25, notes: "c5/2 e5/2 g5/2 b5/2 c6/4 g5/2 e5/2 a4/2 c5/2 e5/2 g5/2 a5/4 e5/2 c5/2 f4/2 a4/2 c5/2 e5/2 f5/4 c5/2 a4/2 g4/2 b4/2 d5/2 f5/2 g5/4 d5/2 b4/2 c5/2 e5/2 g5/2 b5/2 c6/4 g5/2 e5/2 a4/2 c5/2 e5/2 g5/2 a5/4 e5/2 c5/2 f4/2 a4/2 c5/2 e5/2 f5/4 a5/2 c6/2 g5/2 f5/2 e5/2 d5/2 c6/8" },
      { wave: "sq25", gain: 0.3, notes: pump("c2", "c3") + pump("a1", "a2") + pump("f1", "f2") + pump("g1", "g2") + pump("c2", "c3") + pump("a1", "a2") + pump("f1", "f2") + "g1/2 g2/2 g1/2 g2/2 c2/8" },
      { wave: "noise", gain: 0.35, notes: x(ROCK, 8) }
    ] },
    // Doorman: elevator bossa
    street: { bpm: 140, voices: [
      { wave: "tri", gain: 0.45, decay: 0.6, notes: "e5/4 g5/2 r/2 b5/4 a5/2 g5/2 e5/8 r/4 d5/2 e5/2 f5/4 a5/2 r/2 c6/4 b5/2 a5/2 g5/8 r/8 d5/4 f5/2 r/2 a5/4 g5/2 f5/2 e5/8 r/4 c5/2 d5/2 e5/4 g5/2 r/2 b5/4 a5/2 g5/2 c6/8 r/8" },
      { wave: "sq25", gain: 0.22, decay: 0.5, notes: x("c2/6 g2/2 c2/4 g2/4", 2) + x("f2/6 c3/2 f2/4 c3/4", 1) + x("g2/6 d3/2 g2/4 d3/4", 1) + x("d2/6 a2/2 d2/4 a2/4", 1) + x("g2/6 d3/2 g2/4 d3/4", 1) + x("c2/6 g2/2 c2/4 g2/4", 2) },
      { wave: "noise", gain: 0.18, notes: x("k/2 h/2 h/2 k/2 h/2 h/2 k/2 h/2", 8) }
    ] },
    // Vault: In the Hall of the Mountain King
    vault: { bpm: 150, voices: [
      { wave: "sq", gain: 0.3, decay: 0.3, notes: "b3/2 c#4/2 d4/2 e4/2 f#4/2 d4/2 f#4/4 f4/2 c#4/2 f4/4 e4/2 c4/2 e4/4 b3/2 c#4/2 d4/2 e4/2 f#4/2 d4/2 f#4/2 b4/2 a4/2 f#4/2 d4/2 f#4/2 a4/8 f#4/2 g#4/2 a4/2 b4/2 c#5/2 a4/2 c#5/4 c5/2 g#4/2 c5/4 b4/2 g4/2 b4/4 f#4/2 g#4/2 a4/2 b4/2 c#5/2 a4/2 c#5/2 f#5/2 e5/2 c#5/2 a4/2 c#5/2 e5/8" },
      { wave: "sq25", gain: 0.28, decay: 0.12, notes: x("b1/2 r/2", 4) + "f2/2 r/2 f2/2 r/2 e2/2 r/2 e2/2 r/2" + x("b1/2 r/2", 6) + "f#2/2 r/2 f#2/2 r/2" + x("f#2/2 r/2", 4) + "c3/2 r/2 c3/2 r/2 b2/2 r/2 b2/2 r/2" + x("f#2/2 r/2", 6) + "c#3/2 r/2 c#3/2 r/2" },
      { wave: "noise", gain: 0.3, notes: x("k/4 h/4", 16) }
    ] },
    // High Score: Korobeiniki
    arcade: { bpm: 160, voices: [
      { wave: "sq", gain: 0.3, decay: 0.4, notes: "e5/4 b4/2 c5/2 d5/4 c5/2 b4/2 a4/4 a4/2 c5/2 e5/4 d5/2 c5/2 b4/6 c5/2 d5/4 e5/4 c5/4 a4/4 a4/4 r/4 r/2 d5/4 f5/2 a5/4 g5/2 f5/2 e5/6 c5/2 e5/4 d5/2 c5/2 b4/4 b4/2 c5/2 d5/4 e5/4 c5/4 a4/4 a4/4 r/4" },
      { wave: "sq25", gain: 0.3, notes: pump("e2", "e3") + pump("a1", "a2") + pump("g#1", "g#2") + "a1/2 a2/2 a1/2 a2/2 e2/2 e3/2 e2/2 e3/2" + pump("d2", "d3") + pump("c2", "c3") + pump("b1", "b2") + "a1/2 a2/2 a1/2 a2/2 e2/2 e3/2 e2/2 e3/2" },
      { wave: "noise", gain: 0.32, notes: x(ROCK, 8) }
    ] },
    // Stack: an arpeggio with the machines
    machine: { bpm: 150, voices: [
      { wave: "sq", gain: 0.24, decay: 0.15, notes: x("a4/1 c5/1 e5/1 a5/1 e5/1 c5/1 a4/1 c5/1 e5/1 a5/1 e5/1 c5/1 a4/1 c5/1 e5/1 a5/1", 2) + x("f4/1 a4/1 c5/1 f5/1 c5/1 a4/1 f4/1 a4/1 c5/1 f5/1 c5/1 a4/1 f4/1 a4/1 c5/1 f5/1", 2) + x("c5/1 e5/1 g5/1 c6/1 g5/1 e5/1 c5/1 e5/1 g5/1 c6/1 g5/1 e5/1 c5/1 e5/1 g5/1 c6/1", 2) + "g4/1 b4/1 d5/1 g5/1 d5/1 b4/1 g4/1 b4/1 d5/1 g5/1 d5/1 b4/1 g4/1 b4/1 d5/1 g5/1 e4/1 g#4/1 b4/1 e5/1 b4/1 g#4/1 e4/1 g#4/1 b4/1 e5/1 b4/1 g#4/1 e4/1 g#4/1 b4/1 e5/1" },
      { wave: "sq25", gain: 0.3, notes: x("a2/2 a2/2 a2/2 a3/2 a2/2 a2/2 a3/2 a2/2", 2) + x("f2/2 f2/2 f2/2 f3/2 f2/2 f2/2 f3/2 f2/2", 2) + x("c2/2 c2/2 c2/2 c3/2 c2/2 c2/2 c3/2 c2/2", 2) + "g2/2 g2/2 g2/2 g3/2 g2/2 g2/2 g3/2 g2/2 e2/2 e2/2 e2/2 e3/2 e2/2 e2/2 e3/2 e2/2" },
      { wave: "noise", gain: 0.35, notes: x(FOUR, 8) }
    ] },
    // Orbit: The Blue Danube
    space: { bpm: 200, voices: [
      { wave: "tri", gain: 0.5, decay: 0.8, notes: "d4/4 d4/4 f#4/4 a4/4 a4/4 r/4 a5/4 a5/4 r/4 f#5/4 f#5/4 r/4 d4/4 d4/4 f#4/4 a4/4 a4/4 r/4 g5/4 g5/4 r/4 e5/4 e5/4 r/4 c#4/4 c#4/4 e4/4 g4/4 g4/4 r/4 g5/4 g5/4 r/4 e5/4 e5/4 r/4 c#4/4 c#4/4 e4/4 g4/4 g4/4 r/4 f#5/4 f#5/4 r/4 d5/4 d5/4 r/4" },
      { wave: "sq25", gain: 0.22, decay: 0.3, notes: x("d2/4 a3/4 a3/4", 6) + x("a2/4 g3/4 g3/4", 2) + x("a2/4 g3/4 g3/4", 6) + x("d2/4 a3/4 a3/4", 2) }
    ] },
    // Lighthouse: a jig
    sea: { bpm: 125, voices: [
      { wave: "sq", gain: 0.28, decay: 0.5, notes: "d4/4 e4/2 f4/4 g4/2 a4/4 a4/2 a4/6 g4/4 f4/2 e4/4 d4/2 e4/12 d4/4 e4/2 f4/4 g4/2 a4/4 c5/2 a4/6 g4/4 f4/2 e4/4 c4/2 d4/12" },
      { wave: "sq25", gain: 0.26, decay: 0.4, notes: "d2/6 d2/6 d2/6 d2/6 c2/6 c2/6 a1/6 a1/6 d2/6 d2/6 f2/6 f2/6 c2/6 c2/6 d2/6 d2/6" },
      { wave: "noise", gain: 0.25, notes: x("k/4 h/2 s/4 h/2", 8) }
    ] },
    // Switchboard: The Entertainer
    office: { bpm: 180, voices: [
      { wave: "sq", gain: 0.28, decay: 0.35, notes: "r/13 d4/1 d#4/1 e4/1 c5/2 e4/1 c5/2 e4/1 c5/7 c5/1 d5/1 d#5/1 e5/1 c5/1 d5/1 e5/2 b4/1 d5/2 c5/4 r/1 d4/1 d#4/1 e4/1 c5/2 e4/1 c5/2 e4/1 c5/7 c5/1 d5/1 d#5/1 e5/1 c5/1 d5/1 e5/2 b4/1 d5/2 c5/8" },
      { wave: "tri", gain: 0.4, notes: "r/16 c2/2 g3/2 g2/2 g3/2 c2/2 g3/2 g2/2 g3/2 g2/2 f3/2 d2/2 f3/2 g2/2 f3/2 c2/2 e3/2 c2/2 g3/2 g2/2 g3/2 c2/2 g3/2 g2/2 g3/2 g2/2 f3/2 d2/2 f3/2 c2/2 e3/2 c2/4" }
    ] },
    // Marquee: a fanfare
    cinema: { bpm: 150, voices: [
      { wave: "sq", gain: 0.26, decay: 0.5, notes: "c5/2 c5/2 c5/4 e5/4 g5/4 c6/8 g5/4 e5/4 a4/2 a4/2 a4/4 c5/4 e5/4 a5/8 e5/4 c5/4 f4/2 f4/2 f4/4 a4/4 c5/4 f5/8 c5/4 a4/4 g4/2 g4/2 g4/4 b4/4 d5/4 g5/8 r/8" },
      { wave: "tri", gain: 0.35, decay: 0.5, notes: "e4/2 e4/2 e4/4 g4/4 c5/4 e5/8 c5/4 g4/4 c4/2 c4/2 c4/4 e4/4 a4/4 c5/8 a4/4 e4/4 a3/2 a3/2 a3/4 c4/4 f4/4 a4/8 f4/4 c4/4 b3/2 b3/2 b3/4 d4/4 g4/4 b4/8 r/8" },
      { wave: "sq25", gain: 0.26, notes: x("c2/4 c3/4 c2/4 c3/4", 2) + x("a1/4 a2/4 a1/4 a2/4", 2) + x("f1/4 f2/4 f1/4 f2/4", 2) + x("g1/4 g2/4 g1/4 g2/4", 2) },
      { wave: "noise", gain: 0.3, notes: x("k/4 s/4 k/4 s/4", 8) }
    ] },
    // Platform: a train chug
    platform: { bpm: 160, voices: [
      { wave: "sq", gain: 0.27, decay: 0.3, notes: "e5/2 e5/2 g5/4 e5/4 d5/4 c5/2 c5/2 e5/4 c5/4 b4/4 a4/2 a4/2 c5/4 a4/4 g4/4 b4/4 d5/4 g5/8 e5/2 e5/2 g5/4 e5/4 d5/4 c5/2 c5/2 e5/4 c5/4 b4/4 a4/2 a4/2 c5/4 e5/4 d5/4 c5/8 r/8" },
      { wave: "sq25", gain: 0.3, notes: x("c2/2", 8) + x("a1/2", 8) + x("f1/2", 8) + x("g1/2", 8) + x("c2/2", 8) + x("a1/2", 8) + x("f1/2", 8) + x("g1/2", 4) + x("c2/2", 4) },
      { wave: "noise", gain: 0.3, notes: x("k/2 h/1 h/1 s/2 h/1 h/1", 16) }
    ] },
    // Darkroom: slow jazz
    darkroom: { bpm: 110, voices: [
      { wave: "tri", gain: 0.5, decay: 1, notes: "d5/4 f5/4 a5/6 g5/2 f5/4 e5/4 d5/8 e5/4 g5/4 b5/6 a5/2 g5/4 f5/4 e5/8 a4/4 c5/4 e5/4 g5/4 f5/2 e5/2 d5/12" },
      { wave: "sq25", gain: 0.22, decay: 0.5, notes: "d2/4 f2/4 a2/4 c3/4 g2/4 b2/4 d3/4 f3/4 c2/4 e2/4 g2/4 b2/4 a2/4 c#3/4 e3/4 g3/4 d2/4 f2/4 a2/4 c3/4 g2/4 c2/4 g2/4 c2/4" },
      { wave: "noise", gain: 0.14, notes: x("h/4 h/2 h/2 h/4 h/2 h/2", 6) }
    ] },
    // Newsroom: the William Tell finale
    newsroom: { bpm: 180, voices: [
      { wave: "sq", gain: 0.28, decay: 0.2, notes: x("e5/1 e5/1 e5/2 e5/1 e5/1 e5/2 e5/1 e5/1 e5/2 c5/1 e5/1 g5/2", 2) + "g5/1 g5/1 g5/2 a5/1 a5/1 a5/2 g5/1 g5/1 f5/2 e5/1 e5/1 d5/2 c5/1 c5/1 c5/2 d5/1 d5/1 d5/2 e5/1 e5/1 c5/2 e5/1 e5/1 g5/2" + x("e5/1 e5/1 e5/2 e5/1 e5/1 e5/2 e5/1 e5/1 e5/2 c5/1 e5/1 g5/2", 2) + "g5/1 g5/1 g5/2 a5/1 a5/1 a5/2 g5/1 g5/1 f5/2 e5/1 e5/1 d5/2 c5/1 c5/1 c5/2 e5/1 e5/1 e5/2 c5/8" },
      { wave: "sq25", gain: 0.3, decay: 0.12, notes: x("c2/2", 16) + x("g1/2", 8) + x("c2/2", 8) + x("c2/2", 16) + x("g1/2", 8) + x("c2/2", 8) },
      { wave: "noise", gain: 0.3, notes: x("k/1 k/1 s/2", 32) }
    ] }
  };
  function tuneFor(kind) {
    return TUNES[kind] || null;
  }

  // build/audio/player.js
  function waitFor(term, pattern, timeoutMs, now) {
    var deadline = now() + Math.max(1, timeoutMs);
    var buf = "";
    var hit = null;
    while (buf.length < 65536 && now() < deadline) {
      var remaining = deadline - now();
      var v = term.readByte(Math.max(1, Math.min(50, remaining)));
      if (v < 0)
        continue;
      buf += String.fromCharCode(v & 255);
      var m = pattern.exec(buf);
      if (m) {
        hit = m;
        buf = buf.substring(0, m.index || 0) + buf.substring((m.index || 0) + m[0].length);
        break;
      }
    }
    if (buf)
      term.unget(buf);
    return hit;
  }
  function detectSink(term, now) {
    if (!term.ansi())
      return "none";
    term.write(apcFeatureQuery());
    if (waitFor(term, /\x1b\[=7;100;1n/, 700, now))
      return "syncterm";
    term.write(apcStore("fl-probe.wav", base64(silentWav())) + apcLoad(PROBE_SLOT, "fl-probe.wav") + apcUpdate(FX_CHANNEL) + apcQueue(FX_CHANNEL, PROBE_SLOT));
    if (waitFor(term, /\x1b\[=7;2;0n/, 1200, now))
      return "apc";
    return "none";
  }
  function parseCacheList(reply) {
    var out = {};
    var lines = reply.split("\n");
    for (var i = 0; i < lines.length; i++) {
      var m = /^([^\t\r]+)\t([0-9a-fA-F]{32})/.exec(lines[i]);
      if (m)
        out[m[1]] = m[2].toLowerCase();
    }
    return out;
  }
  function readCacheList(term, now) {
    term.write(apcCacheList("fl-*"));
    var m = waitFor(term, /\x1b_SyncTERM:C;L([\s\S]*?)(?:\x1b\\|\x9c)/, 1200, now);
    return m ? m[1] : "";
  }
  function bedName(kind) {
    return (tuneFor(kind) ? "fl-tune-" : "fl-bed-") + kind + ".wav";
  }
  var EVENT_ROLES = ["key", "back", "found", "notfound", "badpass", "locked", "success", "panel", "panelclose", "invalid", "accepted", "sent", "new"];
  var EXTS = ["wav", "ogg", "flac", "mp3"];
  var FILE_CAP = { full: 15e5, lite: 2e5, static: 0 };
  function filesFor(src, viewId, hash, cap) {
    var all = src.list();
    var have = {};
    for (var i = 0; i < all.length; i++)
      have[all[i]] = true;
    var pick = function(dir, role2) {
      for (var e = 0; e < EXTS.length; e++) {
        var rel2 = dir + "/" + role2 + "." + EXTS[e];
        if (have[rel2])
          return rel2;
      }
      return null;
    };
    var out = [];
    var roles = ["intro", "loop"].concat(EVENT_ROLES);
    for (var r = 0; r < roles.length; r++) {
      var role = roles[r];
      var rel = pick(viewId, role) || (role !== "intro" && role !== "loop" ? pick("common", role) : null);
      if (!rel)
        continue;
      var data = src.read(rel);
      if (!data || data.length > cap)
        continue;
      var ext = rel.substr(rel.lastIndexOf("."));
      out.push({ role: role, name: "fl-" + rel.substr(0, rel.indexOf("/")) + "-" + role + ext, data: data, md5: hash(data).toLowerCase() });
    }
    return out;
  }
  var Player = (
    /** @class */
    (function() {
      function Player2(term, kind, muted, rng, now) {
        if (now === void 0) {
          now = function() {
            return 0;
          };
        }
        this.term = term;
        this.rng = rng;
        this.now = now;
        this.ambientKind = "none";
        this.ambientUploaded = {};
        this.ambientSeconds = {};
        this.cached = {};
        this.ready = {};
        this.queue = [];
        this.lastUpload = 0;
        this.loopWanted = false;
        this.pumpGapMs = 300;
        this.loopFileSeconds = 0;
        this.loopName = "";
        this.loopSeconds = 0;
        this.loopNextAt = 0;
        this.kind = kind;
        this.isMuted = muted;
        if (this.on())
          this.term.write(apcVolume(FX_CHANNEL, 60) + apcVolume(AMBIENT_CHANNEL, 25));
      }
      Player2.prototype.supported = function() {
        return this.kind !== "none";
      };
      Player2.prototype.muted = function() {
        return this.isMuted;
      };
      Player2.prototype.on = function() {
        return this.supported() && !this.isMuted;
      };
      Player2.prototype.setCache = function(listing) {
        this.cached = parseCacheList(listing);
      };
      Player2.prototype.prepare = function(files, tier) {
        this.ready = {};
        this.queue = [];
        this.loopWanted = false;
        this.pumpGapMs = tier === "full" ? 300 : 700;
        if (!this.supported())
          return 0;
        this.term.write(apcFlush(FX_CHANNEL));
        this.stopBed();
        var sent = 0;
        for (var i = 0; i < files.length; i++) {
          var f = files[i];
          if (f.role === "intro")
            sent += this.send(f);
          else
            this.queue.push(f);
        }
        return sent;
      };
      Player2.prototype.send = function(f) {
        var sent = 0;
        if (this.cached[f.name] !== f.md5) {
          var w = apcStore(f.name, base64(f.data));
          this.term.write(w);
          this.cached[f.name] = f.md5;
          sent = w.length;
        }
        this.ready[f.role] = f.name;
        if (f.role === "loop") {
          this.loopFileSeconds = wavSeconds(f.data);
          if (this.loopWanted && !this.isMuted)
            this.startLoop();
        }
        return sent;
      };
      Player2.prototype.pump = function(nowMs) {
        this.keepLooping(nowMs);
        if (!this.queue.length || nowMs - this.lastUpload < this.pumpGapMs)
          return 0;
        this.lastUpload = nowMs;
        return this.send(this.queue.shift());
      };
      Player2.prototype.keepLooping = function(nowMs) {
        if (!this.loopName || this.isMuted || nowMs < this.loopNextAt)
          return;
        this.queueBed();
        this.loopNextAt += this.loopSeconds * 1e3 * Player2.LOOP_AHEAD;
      };
      Player2.prototype.queueBed = function() {
        this.term.write(apcLoad(AMBIENT_SLOT, this.loopName) + apcQueue(AMBIENT_CHANNEL, AMBIENT_SLOT));
      };
      Player2.prototype.beginBed = function(name, seconds, prefix) {
        this.term.write(prefix + apcFlush(AMBIENT_CHANNEL));
        this.loopName = name;
        this.loopSeconds = seconds;
        if (seconds <= 0) {
          this.term.write(apcLoad(AMBIENT_SLOT, name) + apcQueue(AMBIENT_CHANNEL, AMBIENT_SLOT, true));
          this.loopName = "";
          return;
        }
        this.queueBed();
        this.queueBed();
        this.loopNextAt = this.now() + seconds * 1e3 * Player2.LOOP_AHEAD;
      };
      Player2.prototype.stopBed = function() {
        this.loopName = "";
        this.term.write(apcFlush(AMBIENT_CHANNEL));
      };
      Player2.prototype.hasFile = function(role) {
        return !!this.ready[role];
      };
      Player2.prototype.playFile = function(name) {
        this.term.write(apcFlush(FX_CHANNEL) + apcLoad(FILE_SLOT, name) + apcQueue(FX_CHANNEL, FILE_SLOT));
      };
      Player2.prototype.setMuted = function(m) {
        this.isMuted = m;
        if (!this.supported())
          return;
        if (m) {
          this.term.write(apcFlush(FX_CHANNEL));
          this.stopBed();
        } else if (this.ready["loop"] && this.loopWanted)
          this.startLoop();
        else if (this.ambientKind !== "none")
          this.startAmbient(this.ambientKind);
      };
      Player2.prototype.intro = function(fallback2) {
        if (!this.on())
          return 0;
        var name = this.ready["intro"];
        if (name) {
          this.playFile(name);
          return 0;
        }
        if (!fallback2)
          return 0;
        var fx = "fl-fx-" + fallback2 + ".wav";
        var sent = 0;
        if (!this.cached[fx]) {
          var w = apcStore(fx, base64(fxWav(fallback2, this.rng)));
          this.term.write(w);
          this.cached[fx] = "synth";
          sent = w.length;
        }
        this.playFile(fx);
        return sent;
      };
      Player2.prototype.play = function(role, tones) {
        if (!this.on())
          return;
        var name = this.ready[role];
        if (name) {
          this.playFile(name);
          return;
        }
        if (tones && tones.length)
          this.term.write(tonesWire(tones));
      };
      Player2.prototype.ambient = function(kind) {
        this.ambientKind = kind;
        this.loopWanted = kind !== "none";
        if (!this.supported())
          return 0;
        if (kind === "none") {
          this.stopBed();
          return 0;
        }
        if (this.isMuted)
          return 0;
        if (this.ready["loop"]) {
          if (this.loopName !== this.ready["loop"])
            this.startLoop();
          return 0;
        }
        if (this.queuedRole("loop"))
          return 0;
        return this.startAmbient(kind);
      };
      Player2.prototype.queuedRole = function(role) {
        for (var i = 0; i < this.queue.length; i++)
          if (this.queue[i].role === role)
            return true;
        return false;
      };
      Player2.prototype.startLoop = function() {
        this.beginBed(this.ready["loop"], this.loopFileSeconds, "");
      };
      Player2.prototype.startAmbient = function(kind) {
        var name = bedName(kind);
        var s = "", seconds = Player2.AMBIENT_SECONDS;
        if (!this.ambientUploaded[kind] && !this.cached[name]) {
          var tune = tuneFor(kind);
          var wav = tune ? tuneWav(tune, this.rng) : ambientWav(kind, Player2.AMBIENT_SECONDS, this.rng);
          seconds = wavSeconds(wav) || seconds;
          s += apcStore(name, base64(wav));
          this.ambientUploaded[kind] = true;
          this.ambientSeconds[kind] = seconds;
        } else
          seconds = this.ambientSeconds[kind] || (tuneFor(kind) ? wavSeconds(tuneWav(tuneFor(kind), this.rng)) : seconds);
        this.beginBed(name, seconds, s);
        return s.length;
      };
      Player2.prototype.stop = function() {
        if (!this.supported())
          return;
        this.queue = [];
        this.term.write(apcFlush(FX_CHANNEL));
        this.stopBed();
      };
      Player2.LOOP_AHEAD = 0.9;
      Player2.AMBIENT_SECONDS = 4;
      return Player2;
    })()
  );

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
    var bi = bar.length - 1;
    var labels = [];
    var sum = 0;
    for (var i = 0; i < bi; i++) {
      var l = bar[i].label;
      labels.push(l);
      sum += l.length;
    }
    var handle = decoded(core.handle, st);
    var pad = 1, gap = 1;
    var width = function() {
      return sum + labels.length * 2 * pad + Math.max(0, labels.length - 1) * gap;
    };
    var room = function() {
      return right - 1 - (handle.length + 8) - 1 - left;
    };
    var tries = [[1, 0], [0, 1], [0, 0]];
    for (var k = 0; k < tries.length && width() > room(); k++) {
      pad = tries[k][0];
      gap = tries[k][1];
    }
    if (width() > room())
      handle = handle.substr(0, Math.max(0, handle.length - (width() - room())));
    var x2 = left;
    for (var i = 0; i < bi; i++) {
      var lab = pad ? " " + labels[i] + " " : labels[i];
      var on = !p && i === core.sel;
      g.text(x2, rows - 1, lab, on ? skin.hiFg : p ? 8 : skin.barFg, on ? skin.hiBg : 0);
      hot.push({ x0: x2, x1: x2 + lab.length, y: rows - 1, bar: i });
      x2 += lab.length + gap;
    }
    var bx = right - 1 - (handle.length + 8), on2 = !p && core.sel === bi;
    g.text(bx, rows - 1, " sysop ", on2 ? skin.hiFg : 8, on2 ? skin.hiBg : 0);
    g.text(bx + 7, rows - 1, handle + " ", on2 ? skin.hiFg : 10, on2 ? skin.hiBg : 0);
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
    var cols = g.cols, R3 = g.rows;
    var w = panelWidth(cols), x2 = Math.floor((cols - w) / 2);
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
    var h = rows.length + 3, y = Math.max(0, Math.floor((R3 - 2 - h) / 2));
    g.curLayer = 0;
    g.curAmbient = false;
    g.fill(x2, y, w, h, " ", 7, skin.bg);
    g.box(x2, y, w, h, skin.fg, skin.bg, !!skin.dbl);
    g.text(x2 + 2, y, " " + up(p.title) + " ", skin.title, skin.bg);
    for (var r = 0; r < rows.length; r++) {
      var row = rows[r], yy = y + 2 + r;
      if (row.item) {
        var idx = row.itemIndex, on = p.focus === idx, lab = (on ? "  " : "   ") + up(row.item.label) + " ";
        g.text(x2 + 3, yy, lab, on ? skin.hiFg : 15, on ? skin.hiBg : skin.bg);
        hot.push({ x0: x2 + 3, x1: x2 + 3 + lab.length, y: yy, panelRow: idx });
      } else if (row.field) {
        var f = row.field, idx = row.i, focused = p.focus === idx;
        if (row.label || !f.multi)
          g.text(x2 + 3, yy, up(f.label), focused ? skin.title : 8, skin.bg);
        if (!f.multi) {
          var shown = f.mask ? repeat("*", f.value.length) : f.value, fx = x2 + 23, fw = w - 26;
          g.fill(fx, yy, fw, 1, " ", 15, 0);
          g.text(fx, yy, shown.length > fw - 1 ? shown.substr(shown.length - (fw - 1)) : shown, 15, 0);
          if (focused)
            st.cursor = { x: fx + Math.min(shown.length, fw - 1), y: yy };
        } else if (!row.label) {
          g.fill(x2 + 5, yy, w - 8, 1, " ", 15, 0);
          g.text(x2 + 5, yy, row.line, 15, 0);
          if (focused)
            st.cursor = { x: x2 + 5 + Math.min(row.line.length, w - 9), y: yy };
        }
        hot.push({ x0: x2 + 3, x1: x2 + w - 3, y: yy, panelRow: idx });
      } else
        g.text(x2 + 3, yy, row.text, row.note ? 14 : 7, skin.bg);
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
    var seen = inp.seen || [];
    var pool = list.filter(function(v2) {
      return v2.id !== inp.lastView && seen.indexOf(v2.id) < 0;
    });
    if (!pool.length)
      pool = list.filter(function(v2) {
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
        var _this = this;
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
        this.probe = null;
        this.clockNow = function() {
          return _this.rt.clock.now();
        };
        this.player = null;
        this.version3d = null;
        this.depthOverride = {};
        this.nextLinkProbe = 0;
        this.goodStreak = 0;
        this.ceiling = "full";
        this.ceilingUntil = 0;
        this.linkTimeouts = 0;
        this.linkDisabled = false;
        this.probeTurn = 0;
        this.suspect = false;
        this.backlog = 0;
        this.backlogAt = 0;
        this.lastRotate = 0;
        this.shown = [];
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
          },
          layerDepth: function(band, world) {
            if (!self.layersEnabled)
              return;
            if (world === null)
              delete self.depthOverride[band];
            else
              self.depthOverride[band] = world;
            self.writeDepthTable();
          }
        };
      };
      Session2.prototype.writeDepthTable = function() {
        if (!this.layersEnabled)
          return;
        var d = this.view.depth || { bands: ["scene"], depths: { scene: 0.08 } };
        var bands = d.bands.slice();
        this.layerTable = {};
        for (var i = 0; i < bands.length && i < 14; i++)
          this.layerTable[bands[i]] = i + 1;
        this.rt.term.write(depthTableWire(bands, d.depths, this.cfg.depthSpread, this.depthOverride));
      };
      Session2.prototype.probeAudio = function() {
        var _this = this;
        if (!this.cfg.sound || this.tier === "static")
          return;
        try {
          var kind = detectSink(this.rt.term, this.clockNow);
          var st = this.rt.store.ip(this.rt.client.ip);
          this.player = new Player(this.rt.term, kind, !!st.muted, function() {
            return _this.rt.rng.next();
          }, this.clockNow);
          this.rt.log.info("audio " + kind);
          if (kind === "none")
            return;
          this.player.setCache(readCacheList(this.rt.term, this.clockNow));
          var self_1 = this;
          this.core.audio = {
            supported: function() {
              return !!self_1.player && self_1.player.supported();
            },
            muted: function() {
              return !!self_1.player && self_1.player.muted();
            },
            toggle: function() {
              if (!self_1.player)
                return;
              self_1.player.setMuted(!self_1.player.muted());
              var s = self_1.rt.store.ip(self_1.rt.client.ip);
              s.muted = self_1.player.muted();
              self_1.rt.store.setIp(self_1.rt.client.ip, s);
            }
          };
        } catch (e) {
          this.rt.log.warn("audio probe failed: " + e);
        }
      };
      Session2.prototype.probeDepth = function() {
        if (!this.cfg.depth3d)
          return;
        var term = this.rt.term;
        if (!may3dbbs(term.ctermVersion(), this.probe ? this.probe.ctermMinor : 0))
          return;
        try {
          var v = probe3d(term, 500, this.clockNow);
          this.version3d = v;
          if (!supportsTextLayers(v))
            return;
          this.layersEnabled = true;
          this.writer.layersEnabled = true;
          this.rt.log.info("3dBBS " + v.major + "." + v.minor + ": text depth on, spread " + this.cfg.depthSpread);
        } catch (e) {
          this.rt.log.warn("3dBBS probe failed: " + e);
        }
      };
      Session2.prototype.playFor = function(e) {
        if (!this.player)
          return;
        var own = this.view.sounds ? this.view.sounds[e] : void 0;
        this.player.play(e, own || DEFAULT_SOUNDS[e]);
      };
      Session2.prototype.soundsFor = function() {
        var _this = this;
        if (!this.player || !this.player.supported())
          return;
        var cap = FILE_CAP[this.tier] || 0;
        var files = cap > 0 ? filesFor(this.rt.sounds, this.view.id, function(s) {
          return _this.rt.hasher.hash(s);
        }, cap) : [];
        this.sent(this.player.prepare(files, this.tier));
        this.ambientFor();
      };
      Session2.prototype.sent = function(bytes) {
        this.drainBacklog();
        this.backlog += bytes;
      };
      Session2.prototype.drainBacklog = function() {
        var now = this.rt.clock.now();
        this.backlog = Math.max(0, this.backlog - (now - this.backlogAt) * Session2.DRAIN_BPMS);
        this.backlogAt = now;
      };
      Session2.prototype.linkQuiet = function() {
        this.drainBacklog();
        return this.backlog < Session2.QUIET_BYTES;
      };
      Session2.prototype.ambientFor = function() {
        if (!this.player)
          return;
        this.sent(this.player.ambient(this.tier !== "static" && this.view.ambient ? this.view.ambient : "none"));
      };
      Session2.prototype.introFor = function() {
        if (!this.player || this.tier === "static")
          return;
        this.sent(this.player.intro(this.view.intro));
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
              for (var x2 = 0; x2 < this.size.cols; x2++) {
                var c = screen.cell(x2, y);
                partial.put(x2, y, c.ch, c.fg, c.bg);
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
        var bonus = {};
        if (this.layersEnabled)
          for (var i = 0; i < this.views.length; i++) {
            var v = this.views[i];
            if (v.depth && v.depth.bands.length >= 4)
              bonus[v.id] = 1.5;
          }
        this.view = selectView({
          views: this.views,
          tier: this.tier,
          size: this.size,
          lastView: ipState.lastView || null,
          forced: this.cfg.view,
          weights: this.cfg.weights,
          rng: this.rt.rng,
          bonus: bonus
        });
        ipState.lastView = this.view.id;
        this.rt.store.setIp(this.rt.client.ip, ipState);
        this.depthOverride = {};
        this.writeDepthTable();
        this.ctx = this.makeCtx();
        this.view.reset(this.ctx);
        var self = this;
        this.core.on(function(e) {
          self.view.onEvent(e, self.ctx);
          self.playFor(e);
        });
        this.soundsFor();
      };
      Session2.prototype.useView = function(v) {
        this.view = v;
        this.depthOverride = {};
        this.writeDepthTable();
        this.ctx = this.makeCtx();
        this.view.reset(this.ctx);
        this.writer.invalidate();
        this.soundsFor();
        this.introFor();
        this.core.dirty = true;
      };
      Session2.prototype.switchView = function(dir) {
        var list = this.views;
        var i = list.indexOf(this.view);
        i = (i + dir + list.length) % list.length;
        this.useView(list[i]);
      };
      Session2.prototype.rotateIfIdle = function() {
        var secs = this.cfg.rotateSeconds;
        if (secs <= 0 || this.cfg.view || this.melting)
          return;
        var core = this.core;
        if (core.mode === "success" || core.mode === "handoff")
          return;
        var now = this.rt.clock.now();
        if (core.idleSeconds() < secs || now - this.lastRotate < secs * 1e3)
          return;
        this.lastRotate = now;
        var ipState = this.rt.store.ip(this.rt.client.ip);
        if (this.shown.indexOf(this.view.id) < 0)
          this.shown.push(this.view.id);
        var pool = eligible(this.views, this.tier, this.size);
        var left = 0;
        for (var i = 0; i < pool.length; i++)
          if (this.shown.indexOf(pool[i].id) < 0)
            left++;
        if (!left)
          this.shown = [this.view.id];
        var next = selectView({
          views: this.views,
          tier: this.tier,
          size: this.size,
          lastView: this.view.id,
          seen: this.shown,
          forced: null,
          weights: this.cfg.weights,
          rng: this.rt.rng
        });
        if (next === this.view)
          return;
        this.shown.push(next.id);
        ipState.lastView = next.id;
        this.rt.store.setIp(this.rt.client.ip, ipState);
        this.rt.log.info("future-login idle: view " + this.view.id + " -> " + next.id);
        this.useView(next);
      };
      Session2.prototype.setTier = function(t, why) {
        if (t === this.tier)
          return;
        this.tier = t;
        this.writer.budget = budgetFor(t);
        this.ctx = this.makeCtx();
        this.view.reset(this.ctx);
        this.ambientFor();
        this.core.dirty = true;
        this.rt.log.info("future-login tier -> " + t + (why ? " (" + why + ")" : ""));
      };
      Session2.prototype.setDepth = function(d) {
        this.depth = d;
        this.writer.depth = d;
        this.ctx = this.makeCtx();
        this.writer.invalidate();
        this.core.dirty = true;
      };
      Session2.prototype.probeColor = function() {
        if (this.cfg.color)
          return;
        try {
          var r = probeColorDepth(this.rt.term, 400, this.clockNow);
          this.probe = r;
          this.rt.log.info("color " + r.depth + " (" + r.reason + ")" + (r.sixel ? ", sixel" : "") + (r.terminal ? ", " + r.terminal : ""));
          this.setDepth(r.depth);
        } catch (e) {
          this.rt.log.warn("color probe failed: " + e);
        }
      };
      Session2.prototype.probeLink = function() {
        if (this.cfg.tier || this.linkDisabled)
          return;
        var now = this.rt.clock.now();
        var lag = this.rt.link.roundTrip();
        var rank = Session2.RANK;
        var bad = lag === null || lag >= Session2.LAG_LITE_MS;
        if (bad && !this.suspect) {
          this.suspect = true;
          this.nextLinkProbe = now + Session2.CONFIRM_MS;
          return;
        }
        this.suspect = false;
        this.nextLinkProbe = now + this.cfg.linkProbeIntervalS * 1e3;
        if (lag === null) {
          this.linkTimeouts++;
          this.goodStreak = 0;
          this.setTier("static", "no reply twice");
          if (this.linkTimeouts >= 2)
            this.linkDisabled = true;
          return;
        }
        if (bad) {
          var target = lag >= Session2.LAG_SLOW_MS ? "static" : "lite";
          if (rank[target] <= rank[this.tier])
            target = this.tier === "full" ? "lite" : "static";
          this.ceiling = target;
          this.ceilingUntil = now + Session2.CEILING_MS;
          this.goodStreak = 0;
          this.setTier(target, "lag " + lag + " ms twice");
          return;
        }
        this.goodStreak++;
        if (now > this.ceilingUntil)
          this.ceiling = "full";
        if (this.goodStreak >= 2 && this.tier !== "full") {
          var up = this.tier === "static" ? "lite" : "full";
          if (rank[up] >= rank[this.ceiling]) {
            this.setTier(up, "lag " + lag + " ms");
            this.goodStreak = 0;
          }
        }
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
      Session2.prototype.recedeArt = function() {
        if (!this.layersEnabled || !this.artGrid)
          return;
        var term = this.rt.term, g = this.artGrid;
        for (var i = 0; i < g.layer.length; i++)
          g.layer[i] = Session2.ART_LAYER;
        this.writer.invalidate();
        this.writer.flush(g, null);
        for (var k = 1; k <= 8; k++) {
          term.write(defineTextLayerSeq(Session2.ART_LAYER, k * 2.25));
          this.rt.clock.sleep(70);
        }
      };
      Session2.prototype.startMelt = function() {
        if (!this.artGrid || this.tier === "static") {
          this.artGrid = null;
          return;
        }
        this.meltDelay = [];
        for (var x2 = 0; x2 < this.size.cols; x2++)
          this.meltDelay.push(this.rt.rng.next() * 0.35);
        this.meltAt = this.now();
        this.melting = true;
      };
      Session2.prototype.drawMelt = function(g) {
        var art = this.artGrid, age = this.now() - this.meltAt;
        if (age > MELT_SECONDS) {
          this.melting = false;
          this.artGrid = null;
          this.core.wake();
          this.introFor();
          return;
        }
        for (var x2 = 0; x2 < this.size.cols; x2++) {
          var a = Math.max(0, age - this.meltDelay[x2]), off = Math.floor(a * a * 70);
          for (var y = this.size.rows - 1; y >= 0; y--) {
            var sy = y - off;
            if (sy < 0)
              break;
            var c = art.cell(x2, sy);
            if (c.ch === " " && c.bg === 0)
              continue;
            g.put(x2, y, c.ch, c.fg, c.bg);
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
          var r = this.rt.link.reading(), p = this.probe;
          this.core.say("view " + this.view.id + " tier " + this.tier + " color " + this.depth + (p ? " (" + p.reason + ")" : "") + " size " + this.size.cols + "x" + this.size.rows + (r ? " link " + r.kbps.toFixed(1) + " KB/s" : "") + (p && p.sixel ? " sixel" : ""), "info");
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
        this.sent(this.writer.flush(g, this.core.mode === "success" || this.core.mode === "handoff" ? null : this.ctx.cursor));
        this.core.dirty = false;
        this.lastFrame = t;
      };
      Session2.prototype.run = function(initialKey) {
        var term = this.rt.term, core = this.core, cfg = this.cfg;
        this.writer.budget = budgetFor(this.tier);
        this.nextLinkProbe = this.rt.clock.now() + cfg.linkProbeIntervalS * 1e3;
        term.mouseOn();
        if (initialKey)
          core.input(initialKey);
        this.recedeArt();
        this.startMelt();
        core.wake();
        if (!this.melting)
          this.introFor();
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
          } else if (!core.panel && core.idleSeconds() > 2) {
            var now = this.rt.clock.now();
            if (now >= this.nextLinkProbe && this.linkQuiet() && this.probeTurn++ % 2 === 0)
              this.probeLink();
            else if (core.mode === "name" && now - this.lastSizeProbe > 1500) {
              this.lastSizeProbe = now;
              var s = probeSize(term, 400, this.clockNow);
              if (s)
                this.resize(s);
            }
          }
          core.tick();
          this.rotateIfIdle();
          if (this.player)
            this.sent(this.player.pump(this.rt.clock.now()));
          if (core.mode === "success" && core.modeAge() * 1e3 >= cfg.successHoldMs)
            core.finish(core.handoff || "logon");
          var t = this.now();
          var due = interval ? (t - this.lastFrame) * 1e3 >= interval : false;
          if (core.dirty || due || this.melting)
            this.draw();
        }
        if (this.player)
          this.player.stop();
        term.clearHotspots();
        term.mouseOff();
        this.writer.reset();
        if (this.layersEnabled)
          term.write(selectTextLayerSeq(0) + depthTableWire([], {}, 0));
        return core.handoff || "hangup";
      };
      Session2.ART_LAYER = 15;
      Session2.CONFIRM_MS = 2e3;
      Session2.CEILING_MS = 6e4;
      Session2.DRAIN_BPMS = 30;
      Session2.QUIET_BYTES = 2e3;
      Session2.RANK = { full: 0, lite: 1, static: 2 };
      Session2.LAG_LITE_MS = 250;
      Session2.LAG_SLOW_MS = 800;
      return Session2;
    })()
  );
  function runSession(rt, cfg, views, hooks) {
    var s = new Session(rt, cfg, views);
    var probed = probeSize(rt.term, 1500, s.clockNow);
    if (probed)
      s.resize(probed);
    var key = s.artStage();
    rt.term.write("\x1B[" + s.size.rows + ";1H" + CONCEAL);
    s.probeColor();
    s.probeDepth();
    s.probeAudio();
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
        this.intro = "modem";
        this.ambient = "hum";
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

  // build/views/base.js
  var SCENE_W = 80;
  var SCENE_H = 23;
  function blink(t, hz) {
    return Math.floor(t * (hz || 2)) % 2 === 0;
  }
  function mask(n) {
    var s = "";
    for (var i = 0; i < n; i++)
      s += "*";
    return s;
  }
  function msgColor(core) {
    return core.msgKind === "ok" ? 10 : core.msgKind === "bad" ? 12 : 11;
  }
  function clock(ms) {
    var d = new Date(ms);
    var h = d.getHours(), m = d.getMinutes();
    return (h < 10 ? "0" : "") + h + ":" + (m < 10 ? "0" : "") + m;
  }
  var ComposedView = (
    /** @class */
    (function() {
      function ComposedView2() {
        this.minSize = { cols: 80, rows: 24 };
        this.scene = new Grid(SCENE_W, SCENE_H);
        this.left = 0;
        this.top = 0;
      }
      ComposedView2.prototype.reset = function(ctx) {
        this.ctx = ctx;
        this.left = compositionLeft(ctx.size);
        this.top = Math.max(0, Math.floor((ctx.size.rows - 2 - SCENE_H) / 2));
        this.scene = new Grid(SCENE_W, SCENE_H);
        this.onReset(ctx);
      };
      ComposedView2.prototype.onReset = function(ctx) {
        void ctx;
      };
      ComposedView2.prototype.backdrop = function(g, t, ctx) {
        void g;
        void t;
        void ctx;
      };
      ComposedView2.prototype.onEvent = function(e, ctx) {
        void e;
        void ctx;
      };
      ComposedView2.prototype.draw = function(g, t, ctx) {
        this.ctx = ctx;
        g.curLayer = ctx.layerOf("backdrop");
        g.curAmbient = true;
        g.clear(0);
        this.backdrop(g, t, ctx);
        var s = this.scene;
        s.curLayer = ctx.layerOf("scene");
        s.curAmbient = false;
        s.clear(-1);
        this.drawScene(s, t, ctx);
        g.blit(s, this.left, this.top);
      };
      ComposedView2.prototype.cursorAt = function(x2, y) {
        this.ctx.cursor = { x: this.left + x2, y: this.top + y };
      };
      ComposedView2.prototype.rnd = function() {
        return this.ctx.rt.rng.next();
      };
      ComposedView2.prototype.full = function() {
        return this.ctx.tier === "full";
      };
      ComposedView2.prototype.still = function() {
        return this.ctx.tier === "static";
      };
      ComposedView2.prototype.nameMode = function() {
        var m = this.ctx.core.mode;
        return m === "name";
      };
      ComposedView2.prototype.successAge = function() {
        return this.ctx.core.mode === "success" ? this.ctx.core.modeAge() : -1;
      };
      ComposedView2.prototype.boardName = function() {
        return this.ctx.rt.board.name.toUpperCase();
      };
      ComposedView2.prototype.setLayer = function(s, band) {
        s.curLayer = this.ctx.layerOf(band);
      };
      return ComposedView2;
    })()
  );
  var FONT5 = {
    F: ["#####", "#....", "####.", "#....", "#...."],
    U: ["#...#", "#...#", "#...#", "#...#", ".###."],
    T: ["#####", "..#..", "..#..", "..#..", "..#.."],
    R: ["####.", "#...#", "####.", "#..#.", "#...#"],
    E: ["#####", "#....", "####.", "#....", "#####"],
    L: ["#....", "#....", "#....", "#....", "#####"],
    A: [".###.", "#...#", "#####", "#...#", "#...#"],
    N: ["#...#", "##..#", "#.#.#", "#..##", "#...#"],
    D: ["####.", "#...#", "#...#", "#...#", "####."],
    S: [".####", "#....", ".###.", "....#", "####."],
    B: ["####.", "#...#", "####.", "#...#", "####."],
    O: [".###.", "#...#", "#...#", "#...#", ".###."],
    I: ["#####", "..#..", "..#..", "..#..", "#####"],
    C: [".####", "#....", "#....", "#....", ".####"],
    M: ["#...#", "##.##", "#.#.#", "#...#", "#...#"],
    H: ["#...#", "#...#", "#####", "#...#", "#...#"],
    G: [".####", "#....", "#..##", "#...#", ".####"],
    K: ["#...#", "#..#.", "###..", "#..#.", "#...#"],
    P: ["####.", "#...#", "####.", "#....", "#...."],
    W: ["#...#", "#...#", "#.#.#", "##.##", "#...#"],
    Y: ["#...#", ".#.#.", "..#..", "..#..", "..#.."],
    V: ["#...#", "#...#", "#...#", ".#.#.", "..#.."],
    X: ["#...#", ".#.#.", "..#..", ".#.#.", "#...#"],
    Z: ["#####", "...#.", "..#..", ".#...", "#####"],
    J: ["..###", "...#.", "...#.", "#..#.", ".##.."],
    Q: [".###.", "#...#", "#.#.#", "#..#.", ".##.#"],
    " ": [".....", ".....", ".....", ".....", "....."],
    "-": [".....", ".....", "#####", ".....", "....."],
    "0": [".###.", "#..##", "#.#.#", "##..#", ".###."],
    "1": ["..#..", ".##..", "..#..", "..#..", ".###."],
    "2": [".###.", "#...#", "...#.", "..#..", "#####"],
    "3": ["####.", "....#", ".###.", "....#", "####."],
    "4": ["#...#", "#...#", "#####", "....#", "....#"],
    "5": ["#####", "#....", "####.", "....#", "####."],
    "6": [".####", "#....", "####.", "#...#", ".###."],
    "7": ["#####", "....#", "...#.", "..#..", "..#.."],
    "8": [".###.", "#...#", ".###.", "#...#", ".###."],
    "9": [".###.", "#...#", ".####", "....#", "####."]
  };
  function bigWord(s, word, x2, y, colorAt, shadow) {
    word = word.toUpperCase();
    for (var k = 0; k < word.length; k++) {
      var gl = FONT5[word.charAt(k)];
      if (!gl)
        continue;
      for (var j = 0; j < 5; j++)
        for (var i = 0; i < 5; i++)
          if (gl[j].charAt(i) === "#") {
            var cx = x2 + k * 6 + i;
            if (shadow !== false)
              s.put(cx + 1, y + j + 1, "\xDB", 8);
            s.put(cx, y + j, "\xDB", colorAt(cx, y + j));
          }
    }
  }
  function bigWordWidth(word) {
    return word.length * 6 - 1;
  }

  // build/views/coldstart.js
  var ColdStartView = (
    /** @class */
    (function(_super) {
      __extends(ColdStartView2, _super);
      function ColdStartView2() {
        var _this = _super !== null && _super.apply(this, arguments) || this;
        _this.id = "coldstart";
        _this.name = "Cold Start";
        _this.intro = "post";
        _this.ambient = "fans";
        _this.weight = 1.3;
        _this.tiers = ["full", "lite", "static"];
        _this.skin = { fg: 2, bg: 0, title: 10, hiFg: 0, hiBg: 2, barFg: 2 };
        _this.depth = { bands: ["scene", "log", "backdrop"], depths: { scene: 0.08, log: 0.35, backdrop: 1 } };
        _this.sounds = {
          key: [{ w: "SQ", f: 2600, ms: 5 }],
          success: [{ w: "SAW", f: 220, ms: 150 }, { w: "SAW", f: 110, ms: 200 }, { w: "SAW", f: 55, ms: 300 }]
        };
        _this.t0 = 0;
        _this.log = [];
        _this.bootLen = 0;
        _this.led = 0;
        return _this;
      }
      ColdStartView2.prototype.onReset = function(ctx) {
        var r = ctx.rt.link.reading(), b = ctx.rt.board;
        var link = r ? r.kbps.toFixed(1) + " KB/s  " + ctx.tier : "unmeasured  " + ctx.tier;
        this.t0 = ctx.rt.clock.now();
        this.log = [
          { text: b.name.toUpperCase(), kind: 10 },
          { text: "node " + b.nodeNum + " of " + b.nodeCount, kind: 2 },
          { text: "", kind: 2 },
          { text: "link ........... " + link, kind: 2 },
          { text: "terminal ....... " + ctx.size.cols + "x" + ctx.size.rows + " cp437 " + (ctx.depth === "true" ? "truecolor" : ctx.depth === "256" ? "256 colors" : "ansi"), kind: 2 },
          { text: "online ......... " + b.onlineNames().length + " callers", kind: 2 },
          { text: "", kind: 2 }
        ];
        this.bootLen = this.log.length;
        this.led = 0;
      };
      ColdStartView2.prototype.onEvent = function(e, ctx) {
        var core = ctx.core;
        if (e === "key" || e === "back") {
          this.led = ctx.rt.clock.now();
          return;
        }
        if (e === "found")
          this.log.push({ text: "login: " + core.userName(), kind: 2 });
        if (e === "notfound") {
          this.log.push({ text: "login: " + core.lastName, kind: 2 });
          this.log.push({ text: "no such user. type new to join", kind: 12 });
        }
        if (e === "badpass" || e === "locked") {
          this.log.push({ text: "password:", kind: 2 });
          this.log.push({ text: e === "locked" ? "too many tries" : "login incorrect", kind: 12 });
          this.log.push({ text: "", kind: 2 });
        }
        if (e === "new") {
          this.log.push({ text: "login: new", kind: 2 });
          this.log.push({ text: "starting signup...", kind: 11 });
        }
        if (e === "success") {
          this.log.push({ text: "password:", kind: 2 });
          this.log.push({ text: "welcome back, " + core.userName().toLowerCase() + ".", kind: 10 });
        }
        if (e === "sent")
          this.log.push({ text: "mail queued.", kind: 11 });
      };
      ColdStartView2.prototype.backdrop = function(g, t, ctx) {
        var bz = rgb(70, 62, 50);
        if (ctx.size.cols > 82 && ctx.size.rows > 26) {
          var x0 = this.left - 1, y0 = this.top - 1, w = SCENE_W + 2, h = SCENE_H + 2;
          g.fill(x0 - 1, y0 - 1, w + 2, 1, FULL, bz);
          g.fill(x0 - 1, y0 + h, w + 2, 1, FULL, bz);
          g.fill(x0 - 1, y0, 1, h, FULL, bz);
          g.fill(x0 + w, y0, 1, h, FULL, bz);
        }
        void t;
      };
      ColdStartView2.prototype.drawScene = function(s, t, ctx) {
        var core = ctx.core, full = this.full(), modem = this.still(), bt = (ctx.rt.clock.now() - this.t0) / 1e3;
        s.fill(0, 0, SCENE_W, SCENE_H, " ", 7, 0);
        if (!modem && bt < 0.8) {
          if (bt < 0.45) {
            var w = Math.floor(bt / 0.45 * SCENE_W);
            s.fill(40 - w / 2, 12, w, 1, UPPER, 15);
          } else {
            var k = Math.floor((bt - 0.45) / 0.35 * 12);
            s.fill(0, 12 - k, SCENE_W, k * 2 + 1, FULL, 2);
            s.fill(0, 12, SCENE_W, 1, FULL, 10);
          }
          return;
        }
        var since = bt - (modem ? 0 : 0.8);
        var budget = modem ? 1e9 : full ? since * 160 : Math.floor(since * 4) * 40;
        var lines = [];
        for (var i = 0; i < this.log.length; i++) {
          var l = this.log[i];
          var text = l.text;
          if (i < this.bootLen) {
            if (budget <= 0)
              break;
            text = text.substr(0, Math.max(0, Math.floor(budget)));
            budget -= l.text.length + 6;
          }
          lines.push({ text: text, kind: l.kind });
        }
        var booted = budget > 0;
        if (booted && core.mode !== "success")
          lines.push({ text: core.mode === "password" ? "password: " : "login: " + core.field, kind: 10, prompt: true });
        this.setLayer(s, "log");
        if (!modem)
          for (var sy = 0; sy < SCENE_H; sy += 2)
            s.fill(0, sy, SCENE_W, 1, " ", 7, rgb(0, 9, 3));
        var top = Math.max(0, lines.length - 20);
        for (var j = top; j < lines.length; j++) {
          var y = 2 + j - top, age = lines.length - 1 - j, l = lines[j];
          var col = l.kind === 2 ? mix(rgb(150, 255, 150), rgb(36, 150, 60), Math.min(1, age / 6)) : l.kind === 10 ? rgb(170, 255, 170) : l.kind;
          s.text(3, y, l.text, col);
          if (l.prompt)
            this.cursorAt(3 + l.text.length, y);
        }
        if (core.msg && core.mode !== "success" && booted)
          s.text(3, Math.min(SCENE_H - 1, 2 + lines.length - top), "# " + core.msg, core.msgKind === "bad" ? 12 : core.msgKind === "ok" ? 10 : 11);
        this.setLayer(s, "scene");
        s.text(3, 0, "node " + ctx.rt.board.nodeNum, 2);
        var led = this.led && ctx.rt.clock.now() - this.led < 120;
        s.text(SCENE_W - 12, 0, "RX", 2);
        s.put(SCENE_W - 9, 0, SQUARE, led ? 10 : 2);
        s.text(SCENE_W - 7, 0, "TX", 2);
        s.put(SCENE_W - 4, 0, SQUARE, full && this.rnd() < 0.1 ? 10 : 2);
        if (full) {
          var band = Math.floor(t * 4 % 40);
          if (band < SCENE_H)
            for (var x2 = 0; x2 < SCENE_W; x2++) {
              var c = s.cell(x2, band);
              if (c.fg === 2)
                s.put(x2, band, c.ch, 10);
            }
        }
        if (core.mode === "success" && !modem) {
          var age = core.modeAge();
          if (age > 1.6) {
            var q = (age - 1.6) / 0.6;
            s.fill(0, 0, SCENE_W, SCENE_H, " ", 7, 0);
            if (q < 1) {
              var lw = Math.floor((1 - q) * SCENE_W);
              s.fill(40 - lw / 2, 12, lw, 1, UPPER, 15);
            } else if (q < 1.8)
              s.put(40, 12, SQUARE, q < 1.4 ? 15 : 7);
          }
        }
      };
      return ColdStartView2;
    })(ComposedView)
  );

  // build/views/doorman.js
  var FLOOR = rgb(72, 66, 78);
  var WARM = rgb(235, 180, 80);
  var HAT = rgb(86, 28, 110);
  var BAND = rgb(205, 90, 225);
  var SKIN = rgb(232, 186, 150);
  var EAR = rgb(200, 150, 120);
  var SUIT = rgb(30, 44, 92);
  var LAPEL = rgb(52, 70, 128);
  var DoormanView = (
    /** @class */
    (function(_super) {
      __extends(DoormanView2, _super);
      function DoormanView2() {
        var _this = _super !== null && _super.apply(this, arguments) || this;
        _this.id = "doorman";
        _this.name = "Doorman";
        _this.intro = "door";
        _this.ambient = "street";
        _this.weight = 1;
        _this.tiers = ["full", "lite", "static"];
        _this.skin = { fg: 15, bg: 1, title: 14, hiFg: 15, hiBg: 5, barFg: 15 };
        _this.depth = { bands: ["scene", "doorman", "door", "backdrop"], depths: { scene: 0.08, doorman: 0.4, door: 0.75, backdrop: 1 } };
        _this.sounds = {
          key: [{ w: "SQ", f: 1800, ms: 6 }],
          badpass: [{ w: "SIN", f: 220, ms: 120 }, { w: "SIN", f: 180, ms: 160 }],
          success: [{ w: "SIN", f: 523, ms: 100 }, { w: "SIN", f: 784, ms: 220 }]
        };
        _this.line = "";
        _this.lineAt = 0;
        return _this;
      }
      DoormanView2.prototype.onReset = function(ctx) {
        this.say("Evening. Who is calling on node " + ctx.rt.board.nodeNum + "?", ctx);
      };
      DoormanView2.prototype.say = function(l, ctx) {
        this.line = l;
        this.lineAt = ctx.rt.clock.now();
      };
      DoormanView2.prototype.onEvent = function(e, ctx) {
        var core = ctx.core, left = core.opts.maxTries - core.attempts;
        var L = null;
        if (e === "found")
          L = "Ah, " + core.userName() + ". Good to see you again. Password, please.";
        if (e === "notfound")
          L = '"' + core.lastName + '"? Not on my list. Type NEW and I will get you a key.';
        if (e === "badpass")
          L = left > 0 ? "Hm. That is not it. " + left + " more " + (left === 1 ? "try" : "tries") + "." : "Let us sort this out.";
        if (e === "locked")
          L = "Too many tries. Let us start over. Your name?";
        if (e === "new")
          L = "A new face. I will walk you over to the signup desk.";
        if (e === "success")
          L = "Right this way, " + core.userName() + ".";
        if (e === "panel" && core.panel)
          L = core.panel.say;
        if (e === "panelclose")
          L = core.mode === "password" ? "Your password, then." : "Who is calling?";
        if (e === "back")
          return;
        if (L)
          this.say(L, ctx);
      };
      DoormanView2.prototype.backdrop = function(g, t, ctx) {
        var fy = this.top + 22;
        for (var x2 = 0; x2 < g.cols; x2++)
          g.put(x2, fy, UPPER, FLOOR, 0);
        for (var y = fy + 1; y < g.rows - 2; y++)
          g.fill(0, y, g.cols, 1, SHADE_M, rgb(40, 36, 46));
        void t;
        void ctx;
      };
      DoormanView2.prototype.drawScene = function(s, t, ctx) {
        var core = ctx.core, full = this.full(), modem = this.still(), age = core.evAge(), succ = this.successAge();
        var openW = succ > 0.6 && !modem ? Math.min(12, Math.floor((succ - 0.6) * 10)) : core.mode === "success" && modem ? 12 : 0;
        for (var fx = 0; fx < SCENE_W; fx++)
          s.put(fx, 22, UPPER, mix(FLOOR, WARM, openW / 12 * Math.max(0, 1 - Math.abs(fx - 69) / 40)), 0);
        this.setLayer(s, "door");
        s.box(63, 3, 14, 19, rgb(120, 85, 40), 0, true);
        s.fill(64, 4, 12, 17, FULL, WARM);
        s.fill(64 + openW, 4, 12 - openW, 17, SHADE_M, rgb(96, 62, 30));
        if (openW < 10)
          s.put(73, 12, SQUARE, rgb(255, 225, 120));
        this.setLayer(s, "doorman");
        var tip = succ > 0.2 && succ < 1.6 ? 1 : 0;
        s.fill(10, 3 - tip, 9, 1, LOWER, HAT);
        s.fill(10, 4 - tip, 9, 1, FULL, HAT);
        s.fill(10, 5 - tip, 9, 1, FULL, BAND);
        s.fill(7, 6 - tip, 15, 1, UPPER, HAT);
        s.fill(9, 7, 11, 6, FULL, SKIN);
        s.put(8, 9, RIGHT, EAR);
        s.put(20, 9, LEFT, EAR);
        s.put(8, 10, RIGHT, EAR);
        s.put(20, 10, LEFT, EAR);
        var typing = (core.ev === "key" || core.ev === "back") && age < 1.2;
        var look = typing ? 2 : full ? [1, 0, 1, 2][Math.floor(t / 1.7) % 4] : 1;
        var blinking = full && t % 3.7 < 0.15 || core.ev === "badpass" && age < 0.2 && !modem;
        for (var e = 0; e < 2; e++) {
          var ex = e ? 16 : 10;
          for (var i = 0; i < 3; i++)
            s.put(ex + i, 9, blinking ? LOWER : FULL, blinking ? EAR : 15, SKIN);
          if (!blinking)
            s.put(ex + look, 9, FULL, rgb(40, 30, 30));
        }
        var sad = (core.ev === "badpass" || core.ev === "notfound" || core.ev === "locked") && age < 2.5;
        var mood = core.mode === "success" ? "smile" : sad ? "frown" : core.ev === "found" && age < 2 ? "smile" : "flat";
        s.text(12, 11, mood === "smile" ? UPPER + LOWER + LOWER + LOWER + UPPER : mood === "frown" ? LOWER + UPPER + UPPER + UPPER + LOWER : LOWER + LOWER + LOWER + LOWER + LOWER, rgb(120, 60, 60), SKIN);
        s.fill(12, 13, 5, 1, FULL, rgb(60, 45, 45));
        s.fill(6, 14, 17, 8, FULL, SUIT);
        s.fill(7, 14, 2, 8, FULL, LAPEL);
        s.fill(20, 14, 2, 8, FULL, LAPEL);
        for (var r = 0; r < 4; r++)
          s.fill(13 - (r < 1 ? 1 : 0), 14 + r, r < 1 ? 5 : 3 - (r > 2 ? 2 : 0), 1, FULL, 15);
        s.text(13, 14, TRI_RIGHT + SQUARE + TRI_LEFT, 12, 15);
        s.put(14, 17, DOT, 0, 15);
        s.put(14, 19, DOT, 15, SUIT);
        s.put(14, 21, DOT, 15, SUIT);
        this.setLayer(s, "scene");
        var shown = full ? Math.floor((ctx.rt.clock.now() - this.lineAt) / 1e3 * 45) : this.line.length;
        var lines = wrap(this.line.substr(0, shown), 30);
        var bh = Math.max(3, lines.length + 2);
        s.fill(27, 5, 32, bh - 2, " ", 7, 0);
        s.box(26, 4, 34, bh, 15, 0);
        s.put(25, 6, TRI_LEFT, 15);
        for (var l = 0; l < lines.length; l++)
          s.text(28, 5 + l, lines[l], 15);
        if (core.mode !== "success") {
          var pass = core.mode === "password";
          s.text(31, 13, pass ? "PASSWORD" : "YOUR NAME", 8);
          s.box(30, 14, 30, 3, pass ? 13 : 11, 0);
          s.put(60, 15, TRI_RIGHT, pass ? 13 : 11);
          var val = pass ? mask(core.field.length) : core.field;
          s.fill(31, 15, 28, 1, " ", 7, 0);
          s.text(32, 15, val, 15);
          this.cursorAt(32 + val.length, 15);
          if (core.msg && !core.panel)
            s.text(27, 19, core.msg.substr(0, 32), core.msgKind === "bad" ? 12 : core.msgKind === "ok" ? 10 : 11);
        }
      };
      return DoormanView2;
    })(ComposedView)
  );

  // build/views/departures.js
  var FLAPCH = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  var TILE = rgb(46, 47, 54);
  var TILE_SPIN = rgb(70, 72, 82);
  var CREAM = rgb(242, 232, 200);
  var AMBER = rgb(255, 182, 40);
  var GREEN = rgb(110, 240, 120);
  var Flap = (
    /** @class */
    (function() {
      function Flap2(len, rng) {
        this.len = len;
        this.rng = rng;
        this.cur = [];
        this.tgt = [];
        this.rem = [];
        for (var i = 0; i < len; i++) {
          this.cur.push(" ");
          this.tgt.push(" ");
          this.rem.push(0);
        }
      }
      Flap2.prototype.set = function(str, tier, stagger) {
        str = String(str).toUpperCase();
        for (var i = 0; i < this.len; i++) {
          var ch = str.charAt(i) || " ";
          if (ch === this.tgt[i])
            continue;
          this.tgt[i] = ch;
          this.rem[i] = tier === "static" ? 0 : tier === "lite" ? 1 + Math.floor(this.rng.next() * 2) : 3 + Math.floor(this.rng.next() * 5) + (stagger ? Math.floor(i * stagger) : 0);
          if (!this.rem[i])
            this.cur[i] = ch;
        }
      };
      Flap2.prototype.step = function() {
        for (var i = 0; i < this.len; i++)
          if (this.rem[i] > 0) {
            this.rem[i] = this.rem[i] - 1;
            this.cur[i] = this.rem[i] ? FLAPCH.charAt(Math.floor(this.rng.next() * FLAPCH.length)) : this.tgt[i];
          }
      };
      Flap2.prototype.draw = function(s, x2, y, fg, bg, gap) {
        for (var i = 0; i < this.len; i++)
          s.put(x2 + i * (gap ? 2 : 1), y, this.cur[i], this.rem[i] ? rgb(150, 150, 160) : fg, this.rem[i] ? TILE_SPIN : bg);
      };
      Flap2.prototype.text = function() {
        return this.tgt.join("");
      };
      return Flap2;
    })()
  );
  var DeparturesView = (
    /** @class */
    (function(_super) {
      __extends(DeparturesView2, _super);
      function DeparturesView2() {
        var _this = _super !== null && _super.apply(this, arguments) || this;
        _this.id = "departures";
        _this.name = "Departures";
        _this.intro = "flapboard";
        _this.ambient = "hall";
        _this.weight = 1;
        _this.tiers = ["full", "lite", "static"];
        _this.skin = { fg: 14, bg: 0, title: 14, hiFg: 0, hiBg: 3, barFg: 14, dbl: true, upper: true };
        _this.depth = { bands: ["scene", "rows", "board", "backdrop"], depths: { scene: 0.08, rows: 0.3, board: 0.55, backdrop: 1 } };
        _this.sounds = {
          key: [{ w: "SQ", f: 300, ms: 6 }, { w: "SQ", f: 260, ms: 6 }],
          found: [{ w: "SQ", f: 300, ms: 6 }, { w: "SQ", f: 260, ms: 6 }, { w: "SQ", f: 300, ms: 6 }, { w: "SIN", f: 880, ms: 120 }],
          success: [{ w: "SIN", f: 660, ms: 120 }, { w: "SIN", f: 880, ms: 120 }, { w: "SIN", f: 1100, ms: 240 }]
        };
        _this.rows = [];
        _this.nextLife = 0;
        _this.lastStep = 0;
        return _this;
      }
      DeparturesView2.prototype.onReset = function(ctx) {
        var rng = ctx.rt.rng, tier = ctx.tier, b = ctx.rt.board;
        this.title = new Flap(28, rng);
        this.clk = new Flap(5, rng);
        this.rows = [];
        var online = b.onlineNames(), doors = b.doorNames(), msgs = b.newMessageCount();
        var h = new Date(ctx.rt.clock.now()).getHours();
        var times2 = [0, 5, 10, 25, 30].map(function(m) {
          return (h < 10 ? "0" : "") + h + ":" + (m < 10 ? "0" : "") + m;
        });
        var specs = [
          [doors[0] || "ARCADE", "N3", ["BOARDING", online.length ? online.length + " IN ARENA" : "OPEN"]],
          ["CHAT", "N1", [online.length + " ABOARD", Math.max(0, online.length - 1) + " ABOARD"]],
          ["MESSAGE BOARDS", "--", [msgs + " NEW", msgs + 1 + " NEW"]],
          [doors[1] || "FILES", "N5", ["DELAYED", "ON TIME"]],
          [b.name.toUpperCase() + " RADIO", "--", ["ON AIR", "REQUESTS OPEN"]]
        ];
        for (var i = 0; i < specs.length; i++) {
          var sp = specs[i];
          var r = { t: new Flap(5, rng), d: new Flap(18, rng), g: new Flap(2, rng), m: new Flap(14, rng), alt: 0, remarks: sp[2] };
          r.t.set(times2[i], tier, 0.6);
          r.d.set(sp[0], tier, 0.6);
          r.g.set(sp[1], tier);
          r.m.set(sp[2][0], tier, 0.6);
          this.rows.push(r);
        }
        this.title.set(b.name.toUpperCase() + " DEPARTURES", tier, 0.5);
        this.nameF = new Flap(14, rng);
        this.passF = new Flap(10, rng);
        this.stat = new Flap(30, rng);
        this.stat.set("CHECK IN BELOW", tier, 0.3);
        this.nextLife = ctx.rt.clock.now() + 4e3;
        this.lastStep = 0;
      };
      DeparturesView2.prototype.onEvent = function(e, ctx) {
        var core = ctx.core, tier = ctx.tier;
        if (e === "success") {
          this.title.set("WELCOME ABOARD " + core.userName(), tier, 0.4);
          for (var i = 0; i < this.rows.length; i++)
            this.rows[i].m.set("DEPARTED", tier, 0.8 + i);
        }
        var m = core.msg.replace(/[^A-Za-z0-9 ,.']/g, "");
        if (e !== "key" && e !== "back" && e !== "panel" && e !== "panelclose")
          this.stat.set(e === "found" ? "FOUND. PROCEED TO GATE" : m, tier, 0.3);
      };
      DeparturesView2.prototype.backdrop = function(g, t, ctx) {
        for (var y = 0; y < g.rows - 2; y++)
          for (var x2 = 0; x2 < g.cols; x2++)
            if ((x2 + y) % 11 === 0)
              g.put(x2, y, "\xFA", rgb(36, 36, 44));
        void t;
        void ctx;
      };
      DeparturesView2.prototype.drawScene = function(s, t, ctx) {
        var core = ctx.core, tier = ctx.tier, now = ctx.rt.clock.now();
        if (tier !== "static" && now > this.nextLife && core.mode !== "success") {
          var r = this.rows[Math.floor(this.rnd() * this.rows.length)];
          r.alt ^= 1;
          r.m.set(r.remarks[r.alt], tier);
          this.nextLife = now + 3e3 + this.rnd() * 4e3;
        }
        var nameMode = core.mode !== "password" && core.mode !== "success";
        var quick = tier === "static" ? "static" : "lite";
        this.nameF.set(nameMode ? core.field : core.userName(), quick);
        this.passF.set(core.mode === "password" ? mask(core.field.length) : core.mode === "success" ? "**********" : "", quick);
        this.clk.set(clock(now), tier);
        if (t - this.lastStep >= 0.1 || tier === "static") {
          this.lastStep = t;
          this.title.step();
          this.clk.step();
          this.nameF.step();
          this.passF.step();
          this.stat.step();
          for (var i = 0; i < this.rows.length; i++) {
            var r = this.rows[i];
            r.t.step();
            r.d.step();
            r.g.step();
            r.m.step();
          }
        }
        this.setLayer(s, "board");
        s.box(0, 0, SCENE_W, SCENE_H, 8, 0, true);
        this.title.draw(s, 3, 1, AMBER, 0);
        this.clk.draw(s, SCENE_W - 9, 1, AMBER, 0);
        s.text(3, 3, "TIME", 3);
        s.text(11, 3, "DESTINATION", 3);
        s.text(32, 3, "GATE", 3);
        s.text(40, 3, "REMARKS", 3);
        s.fill(1, 4, SCENE_W - 2, 1, H_LINE, 8);
        this.setLayer(s, "rows");
        for (var j = 0; j < this.rows.length; j++) {
          var row = this.rows[j], y = 5 + j * 2;
          s.fill(3, y, 5, 1, " ", 7, TILE);
          s.fill(11, y, 18, 1, " ", 7, TILE);
          s.fill(32, y, 2, 1, " ", 7, TILE);
          s.fill(40, y, 14, 1, " ", 7, TILE);
          row.t.draw(s, 3, y, AMBER, TILE);
          row.d.draw(s, 11, y, CREAM, TILE);
          row.g.draw(s, 32, y, AMBER, TILE);
          var dep = row.m.text().replace(/\s+$/, "") === "DEPARTED";
          row.m.draw(s, 40, y, dep ? GREEN : AMBER, TILE);
        }
        this.setLayer(s, "board");
        s.fill(1, 15, SCENE_W - 2, 1, H_DOUBLE, 8);
        s.put(0, 15, T_LEFT_D, 8);
        s.put(SCENE_W - 1, 15, T_RIGHT_D, 8);
        this.setLayer(s, "scene");
        s.text(3, 17, "PASSENGER", 3);
        for (var a = 0; a < 14; a++)
          s.put(17 + a * 2, 17, " ", 7, TILE);
        this.nameF.draw(s, 17, 17, CREAM, TILE, true);
        if (nameMode)
          this.cursorAt(17 + Math.min(13, core.field.length) * 2, 17);
        s.text(3, 19, "BOARDING PASS", 3);
        for (var b = 0; b < 10; b++)
          s.put(17 + b * 2, 19, " ", 7, TILE);
        this.passF.draw(s, 17, 19, core.mode === "success" ? GREEN : AMBER, TILE, true);
        if (core.mode === "password")
          this.cursorAt(17 + Math.min(9, core.field.length) * 2, 19);
        s.text(3, 21, "STATUS", 3);
        this.stat.draw(s, 17, 21, core.msgKind === "bad" ? 12 : core.msgKind === "ok" ? 10 : 14, 0);
      };
      return DeparturesView2;
    })(ComposedView)
  );

  // build/views/vault.js
  var STEEL_HI = rgb(120, 126, 140);
  var STEEL_LO = rgb(28, 30, 38);
  var VaultView = (
    /** @class */
    (function(_super) {
      __extends(VaultView2, _super);
      function VaultView2() {
        var _this = _super !== null && _super.apply(this, arguments) || this;
        _this.id = "vault";
        _this.name = "Vault";
        _this.intro = "vaultdoor";
        _this.ambient = "vault";
        _this.weight = 1;
        _this.tiers = ["full", "lite", "static"];
        _this.skin = { fg: 14, bg: 0, title: 14, hiFg: 0, hiBg: 6, barFg: 7, dbl: true };
        _this.depth = { bands: ["scene", "tumblers", "dial", "backdrop"], depths: { scene: 0.08, tumblers: 0.3, dial: 0.6, backdrop: 1 } };
        _this.sounds = {
          key: [{ w: "SQ", f: 2200, ms: 8 }],
          back: [{ w: "SQ", f: 1600, ms: 8 }],
          found: [{ w: "SQ", f: 160, ms: 40 }, { w: "SILENCE", f: 100, ms: 40 }, { w: "SQ", f: 120, ms: 70 }],
          success: [{ w: "SAW", f: 60, ms: 400 }, { w: "SIN", f: 523, ms: 120 }, { w: "SIN", f: 784, ms: 260 }]
        };
        _this.ang = 0;
        _this.target = 0;
        _this.tmp = new Grid(SCENE_W, SCENE_H);
        return _this;
      }
      VaultView2.prototype.onReset = function() {
        this.ang = 0;
        this.target = 0;
      };
      VaultView2.prototype.onEvent = function(e) {
        if (e === "key")
          this.target += 0.42;
        if (e === "back")
          this.target -= 0.42;
        if (e === "found")
          this.target += Math.PI;
        if (e === "success")
          this.target += Math.PI * 4;
      };
      VaultView2.prototype.backdrop = function(g, t, ctx) {
        for (var y = 0; y < g.rows - 2; y += 4)
          for (var x2 = 0; x2 < g.cols; x2 += 8)
            g.put(x2, y, DOT, rgb(40, 42, 52));
        void t;
        void ctx;
      };
      VaultView2.prototype.drawScene = function(s, t, ctx) {
        var core = ctx.core, full = this.full(), modem = this.still();
        var shake = core.ev === "badpass" && core.evAge() < 0.5 && !modem ? Math.sin(core.evAge() * 50) * 0.12 : 0;
        this.ang = full ? this.ang + (this.target - this.ang) * 0.18 + 3e-3 : this.target;
        s.text(2, 0, this.boardName(), 13);
        s.text(SCENE_W - 7, 0, clock(ctx.rt.clock.now()), 8);
        var cx = 40, cy = 9, rx = 19, ry = 8;
        this.setLayer(s, "dial");
        if (!modem) {
          for (var fy = cy - ry; fy <= cy + ry; fy++)
            for (var fx = cx - rx - 1; fx <= cx + rx + 1; fx++) {
              var nx = (fx - cx) / (rx + 1), ny = (fy - cy) / (ry + 0.5);
              if (nx * nx + ny * ny <= 1)
                s.put(fx, fy, " ", 7, mix(STEEL_HI, STEEL_LO, (nx + ny + 2) / 4));
            }
          for (var a = 0; a < Math.PI * 2; a += 0.02)
            s.put(cx + Math.cos(a) * (rx + 2), cy + Math.sin(a) * (ry + 1), SHADE_D, rgb(70, 74, 86), 0);
          var ticks = 50;
          for (var k = 0; k < ticks; k++) {
            var aa = this.ang + shake + k * Math.PI * 2 / ticks - Math.PI / 2;
            var x2 = cx + Math.cos(aa) * rx, y = cy + Math.sin(aa) * ry;
            if (k % 5 === 0)
              s.text(Math.round(x2) - (k ? 1 : 0), y, String(k * 2), 14);
            else
              s.put(x2, y, DOT, 7);
          }
          for (var sp = 0; sp < 3; sp++) {
            var sa = this.ang * 1.6 + shake + sp * Math.PI * 2 / 3;
            for (var r = 0.25; r < 0.72; r += 0.09)
              s.put(cx + Math.cos(sa) * rx * r, cy + Math.sin(sa) * ry * r, r > 0.6 ? SQUARE : DOT, r > 0.6 ? 15 : 8);
          }
          s.text(cx - 1, cy, "(" + SQUARE + ")", 15);
          s.put(cx, cy - ry - 2, TRI_DOWN, 12);
        } else {
          var open = core.mode === "success" ? 1 : 0;
          s.text(36, 4 - open, LOWER + UPPER + UPPER + UPPER + LOWER, 7);
          s.text(36, 5 - open, FULL + "   " + FULL, 7);
          s.fill(34, 6, 11, 1, LOWER, 14);
          s.fill(34, 7, 11, 5, FULL, 6);
          s.fill(34, 12, 11, 1, UPPER, 6);
          s.put(39, 8, LOWER, 0, 6);
          s.put(39, 9, FULL, 0, 6);
          s.put(39, 10, FULL, 0, 6);
        }
        this.setLayer(s, "scene");
        var nameMode = this.nameMode();
        s.text(13, 20, "ACCOUNT", 8);
        s.text(23, 20, nameMode ? core.field : core.userName(), nameMode ? 11 : 15);
        if (nameMode)
          this.cursorAt(23 + core.field.length, 20);
        this.setLayer(s, "tumblers");
        s.text(13, 22, "TUMBLERS", 8);
        var plen = core.mode === "password" ? core.field.length : core.mode === "success" ? 12 : 0;
        if (core.mode === "password")
          this.cursorAt(23 + Math.min(11, plen) * 3, 22);
        var bad = core.ev === "badpass" && core.evAge() < 0.8;
        for (var i = 0; i < 12; i++) {
          var lit = i < plen, rising = full && lit && i === plen - 1 && core.ev === "key" && core.evAge() < 0.15;
          var glow = lit ? Math.min(1, 0.55 + (plen - i) * 0.06) : 0;
          var col = core.mode === "success" ? rgb(255, 240, 160) : bad ? rgb(230, 60, 60) : lit ? mix(rgb(255, 200, 80), rgb(255, 255, 230), glow - 0.55) : rgb(70, 56, 38);
          s.put(23 + i * 3, 22, lit && !rising ? FULL : LOWER, bad && !lit ? rgb(120, 40, 40) : col);
          s.put(23 + i * 3, 21, lit && !rising ? LOWER : " ", col);
        }
        this.setLayer(s, "scene");
        if (core.msg)
          s.center(19, core.msg, msgColor(core));
        if (core.mode === "success" && !modem) {
          var age = core.modeAge();
          if (age > 0.9) {
            var off = Math.min(42, Math.floor(Math.pow((age - 0.9) / 1.2, 2) * 42));
            this.splitReveal(s, off, core.userName());
          }
        }
        void blink;
        void SHADE_L;
      };
      VaultView2.prototype.splitReveal = function(s, off, who) {
        var tmp = this.tmp;
        tmp.copyFrom(s);
        s.clear(-1);
        for (var y = 0; y < SCENE_H; y++)
          for (var gx = 40 - off; gx < 40 + off; gx++)
            s.put(gx, y, y % 2 ? SHADE_D : FULL, mix(rgb(255, 215, 90), rgb(130, 80, 10), Math.abs(gx - 40) / 42), 0);
        var w = "WELCOME BACK, " + who.toUpperCase();
        if (off > w.length / 2 + 2)
          s.text(40 - Math.floor(w.length / 2), 12, w, 0, 6);
        for (var y = 0; y < SCENE_H; y++)
          for (var x2 = 0; x2 < SCENE_W; x2++) {
            var i = y * SCENE_W + x2;
            if (tmp.bg[i] < 0)
              continue;
            var nx = x2 < 40 ? x2 - off : x2 + off;
            if (nx >= 0 && nx < SCENE_W)
              s.put(nx, y, tmp.ch[i], tmp.fg[i], tmp.bg[i]);
          }
      };
      return VaultView2;
    })(ComposedView)
  );

  // build/views/tuner.js
  var BANDS = [["CHAT", 9], ["DOORS", 22], ["MAIL", 35], ["RADIO", 48], ["ART", 61]];
  var WOOD = rgb(112, 70, 34);
  var BACKLIT = rgb(248, 234, 192);
  var INK = rgb(80, 58, 28);
  var NOISE_CHARS = [SHADE_L, SHADE_M, SHADE_D, DOT];
  var TunerView = (
    /** @class */
    (function(_super) {
      __extends(TunerView2, _super);
      function TunerView2() {
        var _this = _super !== null && _super.apply(this, arguments) || this;
        _this.id = "tuner";
        _this.name = "Tuner";
        _this.intro = "tuning";
        _this.ambient = "hiss";
        _this.weight = 1;
        _this.tiers = ["full", "lite", "static"];
        _this.skin = { fg: 6, bg: 0, title: 14, hiFg: 0, hiBg: 6, barFg: 14, dbl: true };
        _this.depth = { bands: ["scene", "needle", "dial", "cabinet", "backdrop"], depths: { scene: 0.08, needle: 0.2, dial: 0.45, cabinet: 0.7, backdrop: 1 } };
        _this.sounds = {
          key: [{ w: "SIN", f: 600, ms: 20 }, { w: "SIN", f: 900, ms: 20 }],
          badpass: [{ w: "SAW", f: 90, ms: 300 }],
          success: [{ w: "SIN", f: 440, ms: 500 }]
        };
        _this.needle = 8;
        return _this;
      }
      TunerView2.prototype.onReset = function() {
        this.needle = 8;
      };
      TunerView2.prototype.backdrop = function(g, t, ctx) {
        var shelf = this.top + 23;
        if (shelf < g.rows - 2)
          for (var y = shelf; y < g.rows - 2; y++)
            g.fill(0, y, g.cols, 1, y === shelf ? LOWER : FULL, mix(WOOD, rgb(40, 24, 10), 0.6));
        void t;
        void ctx;
      };
      TunerView2.prototype.drawScene = function(s, t, ctx) {
        var core = ctx.core, full = this.full(), modem = this.still(), succ = this.successAge();
        var len = core.field.length, nameMode = core.mode !== "password" && core.mode !== "success";
        var target = succ > 0 ? 50 : nameMode ? 8 + len * 2.2 : 30 + len * 2.4;
        this.needle = full ? this.needle + (target - this.needle) * 0.2 : target;
        var noise = succ > 0 ? 0 : core.ev === "badpass" && core.evAge() < 0.9 ? 1 : nameMode ? Math.max(0.35, 0.95 - len * 0.06) : Math.max(0.1, 0.5 - len * 0.07);
        this.setLayer(s, "cabinet");
        for (var wy = 1; wy < 23; wy++)
          for (var wx = 2; wx < 78; wx++) {
            var g = (wx * 7 + wy * 13) % 7 / 7;
            s.put(wx, wy, FULL, mix(WOOD, rgb(80, 46, 20), g * 0.6));
          }
        s.fill(4, 2, 72, 20, " ", 7, 0);
        s.text(5, 2, this.boardName(), rgb(255, 215, 120));
        s.text(6 + this.boardName().length, 2, "SIX-BAND RECEIVER", rgb(150, 110, 60));
        s.put(72, 2, SQUARE, succ > 0 ? 12 : 4);
        s.text(66, 2, "ON AIR", succ > 0 ? 12 : 8);
        this.setLayer(s, "dial");
        s.fill(6, 5, 68, 4, " ", 7, BACKLIT);
        s.box(5, 4, 70, 6, rgb(190, 150, 80), 0);
        for (var x2 = 7; x2 < 73; x2++)
          s.put(x2, 5, x2 % 4 === 0 ? V_LINE : DOT, INK, BACKLIT);
        for (var f = 0; f <= 10; f++)
          s.text(7 + f * 6 + (f > 5 ? -1 : 0), 6, String(88 + f * 2), INK, BACKLIT);
        for (var b = 0; b < BANDS.length; b++)
          s.text(BANDS[b][1], 8, BANDS[b][0], rgb(40, 100, 160), BACKLIT);
        this.setLayer(s, "needle");
        var nx = Math.round(7 + this.needle);
        for (var ny = 5; ny < 9; ny++) {
          s.put(nx, ny, V_LINE, rgb(220, 30, 30), BACKLIT);
          if (nx + 1 < 73)
            s.put(nx + 1, ny, V_LINE, rgb(220, 205, 165), BACKLIT);
        }
        s.put(nx, 4, TRI_DOWN, rgb(220, 30, 30));
        this.setLayer(s, "dial");
        s.box(5, 11, 50, 7, 2, 0);
        s.curAmbient = true;
        for (var sx = 6; sx < 54; sx++) {
          var phase = modem ? sx * 0.45 : sx * 0.45 - t * 7;
          var wy = 14 + Math.round(Math.sin(phase) * 2 * (1 - noise * 0.6));
          if (!modem) {
            var gy = 14 + Math.round(Math.sin(phase - 0.35) * 2 * (1 - noise * 0.6));
            s.put(sx, gy, SHADE_M, rgb(20, 90, 36));
          }
          if (this.rnd() > noise || modem)
            s.put(sx, wy, FULL, succ > 0 ? rgb(120, 255, 140) : rgb(60, 220, 90));
          if (!modem && this.rnd() < noise)
            s.put(sx, 12 + Math.floor(this.rnd() * 5), NOISE_CHARS[Math.floor(this.rnd() * 4)], 8);
        }
        s.curAmbient = false;
        var bars = Math.round((1 - noise) * 10);
        s.text(58, 12, "SIGNAL", 8);
        for (var m = 0; m < 10; m++)
          s.put(58 + m, 13, m < bars ? FULL : LOWER, m < bars ? hsv(40 + m * 8, 0.9, 1) : rgb(70, 60, 50));
        s.text(58, 15, "TUNE", 8);
        s.text(66, 15, "VOL", 8);
        var ka = this.needle / 6;
        s.text(58, 16, "(" + "|/-\\".charAt(Math.floor(ka) % 4) + ")", 15);
        s.text(66, 16, "(" + (succ > 0 ? "/" : "-") + ")", 15);
        this.setLayer(s, "scene");
        s.text(6, 19, "CALL SIGN", 8);
        s.text(17, 19, nameMode ? core.field.substr(0, 20) : core.userName(), nameMode ? 11 : 15);
        if (nameMode)
          this.cursorAt(17 + Math.min(20, core.field.length), 19);
        s.text(40, 19, "CODE", 8);
        s.text(46, 19, core.mode === "password" ? mask(Math.min(20, core.field.length)) : succ > 0 ? "LOCKED" : "", succ > 0 ? 10 : 13);
        if (core.mode === "password")
          this.cursorAt(46 + Math.min(20, core.field.length), 19);
        if (core.msg)
          s.text(6, 20, core.msg.substr(0, 66), msgColor(core));
        void SCENE_W;
      };
      return TunerView2;
    })(ComposedView)
  );

  // build/views/arcade.js
  var RANKS = ["1ST", "2ND", "3RD", "4TH", "5TH", "6TH", "7TH", "8TH"];
  var ArcadeView = (
    /** @class */
    (function(_super) {
      __extends(ArcadeView2, _super);
      function ArcadeView2() {
        var _this = _super !== null && _super.apply(this, arguments) || this;
        _this.id = "arcade";
        _this.name = "High Score";
        _this.intro = "coin";
        _this.ambient = "arcade";
        _this.weight = 1;
        _this.tiers = ["full", "lite", "static"];
        _this.skin = { fg: 12, bg: 0, title: 14, hiFg: 15, hiBg: 4, barFg: 11, upper: true };
        _this.depth = { bands: ["scene", "logo", "table", "backdrop"], depths: { scene: 0.08, logo: 0.15, table: 0.45, backdrop: 1 } };
        _this.sounds = {
          key: [{ w: "SQ", f: 1046, ms: 25 }],
          found: [{ w: "SQ", f: 1318, ms: 60 }, { w: "SQ", f: 1568, ms: 60 }],
          badpass: [{ w: "SQ", f: 196, ms: 120 }, { w: "SQ", f: 147, ms: 220 }],
          success: [{ w: "SQ", f: 523, ms: 80 }, { w: "SQ", f: 659, ms: 80 }, { w: "SQ", f: 784, ms: 80 }, { w: "SQ", f: 1046, ms: 160 }, { w: "SQ", f: 784, ms: 80 }, { w: "SQ", f: 1046, ms: 320 }]
        };
        _this.scores = [];
        _this.stars = [];
        return _this;
      }
      ArcadeView2.prototype.onReset = function(ctx) {
        this.scores = ctx.rt.board.topCallers().slice(0, 6);
        if (!this.scores.length)
          this.scores = [{ name: "SYSOP", score: 1e3 }];
        this.stars = [];
        for (var i = 0; i < Math.floor(ctx.size.cols * ctx.size.rows / 30); i++)
          this.stars.push([Math.floor(this.rnd() * ctx.size.cols), Math.floor(this.rnd() * (ctx.size.rows - 2)), this.rnd()]);
      };
      ArcadeView2.prototype.backdrop = function(g, t) {
        var full = this.full();
        for (var i = 0; i < this.stars.length; i++) {
          var st = this.stars[i];
          var tw = full ? Math.sin(t * 2 + st[2] * 30) > 0.6 : st[2] > 0.7;
          g.put(st[0], st[1], st[2] > 0.85 ? "*" : ".", tw ? 15 : 8);
        }
      };
      ArcadeView2.prototype.drawScene = function(s, t, ctx) {
        var core = ctx.core, full = this.full(), modem = this.still(), succ = this.successAge();
        var top = this.scores[0] ? this.scores[0].score : 0;
        s.text(3, 0, "1UP", 12);
        s.text(7, 0, "000000", 15);
        s.text(34, 0, "HI SCORE", 12);
        s.text(43, 0, padLeft(String(top), 6, "0"), 15);
        s.text(SCENE_W - 10, 0, "NODE " + ctx.rt.board.nodeNum, 12);
        this.setLayer(s, "logo");
        var word = this.boardName().substr(0, 12), lx = Math.floor((SCENE_W - bigWordWidth(word)) / 2);
        bigWord(s, word, lx, 2, function(x2, y2) {
          return modem ? 14 : mix(rgb(255, 90, 220), rgb(90, 210, 255), ((y2 - 2) / 5 + (full ? t * 0.4 % 1 : 0)) % 1);
        });
        this.setLayer(s, "table");
        s.center(8, "HIGH SCORES", full && !blink(t, 1) ? 11 : 14);
        var me = core.mode === "password" || core.mode === "success", myName = core.userName().toUpperCase().substr(0, 10);
        var rows = this.scores.slice();
        if (me)
          rows.push({ name: myName, score: succ > 0 ? top + 1790 : 0 });
        rows.sort(function(a, b) {
          return b.score - a.score;
        });
        for (var i = 0; i < rows.length && i < 7; i++) {
          var r = rows[i], y = 10 + i, mine = me && r.name === myName;
          var col = mine ? blink(t, 4) || modem ? 15 : 13 : modem ? [14, 11, 10, 13, 12, 9][i % 6] : hsv(i * 48 + (full ? t * 70 : 0), 0.75, 1);
          s.text(24, y, RANKS[i], col);
          s.text(30, y, r.name.toUpperCase().substr(0, 12), col);
          s.text(44, y, mine && succ < 0 ? "------" : padLeft(String(r.score), 6, "0"), col);
        }
        this.setLayer(s, "scene");
        if (succ > 0) {
          s.fill(14, 17, 52, 3, " ", 15, 5);
          s.center(18, "PLAYER 1  READY", full && blink(succ, 6) ? 14 : 15, 5);
          return;
        }
        var nameMode = core.mode !== "password";
        s.text(14, 17, "ENTER YOUR NAME", nameMode ? 11 : 8);
        var name = nameMode ? core.field : core.userName();
        for (var k = 0; k < 10; k++)
          s.put(32 + k * 2, 17, (name.charAt(k) || "_").toUpperCase(), name.charAt(k) ? 15 : 8);
        s.text(14, 19, "SECRET CODE", nameMode ? 8 : 11);
        var bad = core.ev === "badpass" && core.evAge() < 0.8;
        for (var p = 0; p < 10; p++)
          s.put(32 + p * 2, 19, !nameMode && p < core.field.length ? "*" : "_", bad ? 12 : !nameMode && p < core.field.length ? 13 : 8);
        var cur = Math.min(9, core.field.length);
        this.cursorAt(32 + cur * 2, nameMode ? 17 : 19);
        if (core.msg)
          s.center(21, core.msg.toUpperCase().substr(0, 76), core.msgKind === "ok" ? 10 : core.msgKind === "bad" ? 12 : 11);
        s.text(3, 22, "CREDIT 01", 15);
        s.text(SCENE_W - 14, 22, "PRESS ENTER", full && !blink(t, 1.5) ? 0 : 14);
        void UPPER;
      };
      return ArcadeView2;
    })(ComposedView)
  );

  // build/views/stack.js
  var COLORS = [rgb(232, 72, 72), rgb(244, 204, 60), rgb(84, 222, 104), rgb(70, 212, 232), rgb(96, 122, 255), rgb(224, 92, 232)];
  var StackView = (
    /** @class */
    (function(_super) {
      __extends(StackView2, _super);
      function StackView2() {
        var _this = _super !== null && _super.apply(this, arguments) || this;
        _this.id = "stack";
        _this.name = "Stack";
        _this.intro = "rackpower";
        _this.ambient = "machine";
        _this.weight = 1;
        _this.tiers = ["full", "lite", "static"];
        _this.skin = { fg: 9, bg: 0, title: 11, hiFg: 15, hiBg: 1, barFg: 9, dbl: true };
        _this.depth = { bands: ["scene", "falling", "blocks", "well", "backdrop"], depths: { scene: 0.08, falling: 0.15, blocks: 0.45, well: 0.7, backdrop: 1 } };
        _this.sounds = {
          key: [{ w: "SAW", f: 80, ms: 40 }],
          found: [{ w: "SIN", f: 440, ms: 40 }, { w: "SIN", f: 660, ms: 40 }, { w: "SIN", f: 880, ms: 40 }, { w: "SIN", f: 1320, ms: 120 }],
          badpass: [{ w: "SAW", f: 120, ms: 60 }, { w: "SAW", f: 90, ms: 60 }, { w: "SAW", f: 60, ms: 120 }]
        };
        _this.spawn = [];
        _this.clearing = null;
        _this.lastPass = "";
        return _this;
      }
      StackView2.prototype.onReset = function() {
        this.spawn = [];
        this.clearing = null;
        this.lastPass = "";
      };
      StackView2.prototype.onEvent = function(e, ctx) {
        var core = ctx.core, now = ctx.rt.clock.now();
        if (e === "key")
          this.spawn[core.field.length - 1] = now;
        if (e === "found" || e === "badpass" || e === "notfound" || e === "locked" || e === "new" || e === "success") {
          this.clearing = { kind: e, at: now, text: e === "found" || e === "notfound" || e === "new" ? core.lastName : this.lastPass };
          this.spawn = [];
        }
      };
      StackView2.prototype.block = function(s, x2, y, ch, col) {
        var rgbCol = isRgb(col), lit = rgbCol ? mix(col, rgb(255, 255, 255), 0.45) : 15, dark = rgbCol ? mix(col, rgb(0, 0, 0), 0.55) : col === 8 ? 0 : 8;
        s.fill(x2, y, 4, 1, " ", 15, col);
        s.put(x2, y, LEFT, lit, col);
        s.put(x2 + 1, y, ch, rgbCol ? rgb(255, 255, 255) : col === 15 || col === 14 ? 0 : 15, col);
        s.fill(x2, y + 1, 4, 1, UPPER, dark);
      };
      StackView2.prototype.backdrop = function(g, t, ctx) {
        for (var y = 1; y < g.rows - 2; y += 2)
          for (var x2 = 0; x2 < g.cols; x2 += 4)
            g.put(x2, y, "\xFA", rgb(30, 34, 60));
        void t;
        void ctx;
      };
      StackView2.prototype.drawScene = function(s, t, ctx) {
        var core = ctx.core, full = this.full(), modem = this.still(), fall = full ? 0.45 : 0.25, now = ctx.rt.clock.now();
        if (core.mode === "password")
          this.lastPass = core.field;
        s.text(3, 1, this.boardName(), 13);
        this.setLayer(s, "well");
        s.fill(28, 1, 24, 21, " ", 7, 0);
        for (var y = 1; y < 22; y++) {
          s.put(27, y, V_DOUBLE, 8);
          s.put(52, y, V_DOUBLE, 8);
        }
        s.fill(27, 22, 26, 1, H_DOUBLE, 8);
        s.put(27, 22, BL_D, 8);
        s.put(52, 22, BR_D, 8);
        var pass = core.mode === "password";
        var str = core.mode === "success" ? "" : pass ? mask(core.field.length) : core.field;
        this.setLayer(s, "blocks");
        for (var i = 0; i < str.length && i < 30; i++) {
          var col = i % 6, row = Math.floor(i / 6), ty = 20 - row * 2;
          var sp = this.spawn[i] || 0, q = modem ? 1 : Math.min(1, (now - sp) / 1e3 / fall);
          var yy = Math.round(1 + (ty - 1) * q * q);
          if (q < 1)
            this.setLayer(s, "falling");
          else
            this.setLayer(s, "blocks");
          this.block(s, 28 + col * 4, yy, str.charAt(i).toUpperCase(), pass ? 5 : COLORS[(i + row) % 6]);
        }
        this.setLayer(s, "blocks");
        var c = this.clearing;
        if (c && !modem) {
          var age = (now - c.at) / 1e3, bad = c.kind === "badpass" || c.kind === "locked" || c.kind === "notfound";
          var txt = c.kind === "badpass" || c.kind === "locked" || c.kind === "success" ? mask(c.text.length) : c.text;
          if (age < 0.9)
            for (var k = 0; k < txt.length && k < 30; k++) {
              var cc = k % 6, rr = Math.floor(k / 6);
              var by = 20 - rr * 2;
              if (bad) {
                by += Math.floor(age * age * 30);
                if (by > 21)
                  continue;
                this.block(s, 28 + cc * 4, by, txt.charAt(k).toUpperCase(), 8);
              } else
                this.block(s, 28 + cc * 4, by, txt.charAt(k).toUpperCase(), blink(age, 8) ? 15 : 14);
            }
        }
        if (core.mode === "success") {
          var sa = core.modeAge();
          for (var ln = 0; ln < 10; ln++) {
            var lc = COLORS[(ln + Math.floor(sa * 6)) % 6];
            if (sa > 0.4 + ln * 0.12)
              s.fill(28, 20 - ln * 2, 24, 2, ln % 2 ? LOWER : FULL, lc, 0);
          }
          if (sa > 1.6)
            s.text(31, 11, " WELCOME BACK ", 0, 7);
        }
        this.setLayer(s, "scene");
        var nameMode = core.mode !== "password" && core.mode !== "success";
        s.text(3, 4, "PLAYER", 8);
        s.text(3, 5, nameMode ? core.field.substr(0, 22) : core.userName(), nameMode ? 11 : 15);
        if (nameMode)
          this.cursorAt(3 + Math.min(22, core.field.length), 5);
        s.text(3, 8, "CODE", 8);
        s.text(3, 9, pass ? mask(Math.min(22, core.field.length)) : "", 13);
        if (pass)
          this.cursorAt(3 + Math.min(22, core.field.length), 9);
        if (core.msg) {
          var lines = wrap(core.msg, 22);
          for (var l = 0; l < lines.length && l < 6; l++)
            s.text(3, 12 + l, lines[l], msgColor(core));
        }
        s.text(56, 4, "NEXT", 8);
        this.block(s, 56, 5, "?", full && blink(t, 1) ? 13 : 5);
        s.text(56, 9, "LEVEL", 8);
        s.text(56, 10, (ctx.rt.board.nodeNum < 10 ? "0" : "") + ctx.rt.board.nodeNum, 15);
        s.text(56, 12, "ONLINE", 8);
        s.text(56, 13, (ctx.rt.board.onlineNames().length < 10 ? "0" : "") + ctx.rt.board.onlineNames().length, 15);
        s.text(56, 15, "TRIES", 8);
        s.text(56, 16, String(Math.max(0, core.opts.maxTries - core.attempts)), 15);
        void SCENE_W;
      };
      return StackView2;
    })(ComposedView)
  );

  // build/views/orbit.js
  var OrbitView = (
    /** @class */
    (function(_super) {
      __extends(OrbitView2, _super);
      function OrbitView2() {
        var _this = _super !== null && _super.apply(this, arguments) || this;
        _this.id = "orbit";
        _this.name = "Orbit";
        _this.intro = "launch";
        _this.ambient = "space";
        _this.weight = 1;
        _this.tiers = ["full", "lite"];
        _this.skin = { fg: 5, bg: 0, title: 13, hiFg: 15, hiBg: 5, barFg: 11 };
        _this.depth = { bands: ["scene", "front", "card", "back", "backdrop"], depths: { scene: 0.08, front: 0.2, card: 0.35, back: 0.8, backdrop: 1 } };
        _this.tags = [];
        _this.joinT = 0;
        _this.chat = [];
        return _this;
      }
      OrbitView2.prototype.onReset = function(ctx) {
        var names = ctx.rt.board.onlineNames().slice(0, 8);
        if (!names.length)
          names.push("nobody yet");
        this.tags = names.map(function(n, i) {
          return { n: n, ph: i * (Math.PI * 2 / names.length), sp: 0.18 + i % 3 * 0.05 };
        });
        var b = ctx.rt.board;
        this.chat = [
          "<" + (names[0] || "sysop") + "> anyone around tonight?",
          "<" + (names[1] || names[0] || "sysop") + "> " + b.name.toLowerCase() + " radio has the good stuff on",
          "<" + (names[2] || names[0] || "sysop") + "> new art in the archive",
          "<" + (names[3] || names[0] || "sysop") + "> brb, kettle",
          "<" + (names[4] || names[0] || "sysop") + "> " + b.newMessageCount() + " new on the boards"
        ];
        this.joinT = 0;
      };
      OrbitView2.prototype.onEvent = function(e, ctx) {
        if (e === "success")
          this.joinT = ctx.rt.clock.now();
      };
      OrbitView2.prototype.backdrop = function(g, t, ctx) {
        var full = this.full();
        g.curAmbient = true;
        for (var c = 0; c < this.chat.length; c++) {
          var line = this.chat[c];
          var row = [1, 2, 3, g.rows - 5, g.rows - 4][c], len = line.length + 30;
          var x2 = full ? g.cols - Math.floor((t * (3 + c) + c * 23) % (g.cols + len)) : c % 2 ? g.cols - line.length - 2 : 2;
          g.text(x2, row, line, 8);
        }
        void ctx;
      };
      OrbitView2.prototype.drawScene = function(s, t, ctx) {
        var core = ctx.core, now = ctx.rt.clock.now();
        var cx = 40, cy = 11, rx = 31, ry = 6;
        this.setLayer(s, "back");
        for (var a = 0; a < Math.PI * 2; a += 0.05)
          s.put(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, DOT, mix(rgb(30, 40, 90), rgb(90, 140, 220), (Math.sin(a) + 1) / 2));
        var tags = this.tags.slice();
        var joinAge = core.mode === "success" ? (now - this.joinT) / 1e3 : -1;
        if (joinAge > 1.3)
          tags.push({ n: core.userName(), ph: 0, sp: 0.2, me: true, base: this.joinT + 1300 });
        var pos = tags.map(function(g) {
          var ang = g.ph + (g.me ? (now - g.base) / 1e3 * g.sp + Math.PI / 2 : t * g.sp);
          return { g: g, x: cx + Math.cos(ang) * rx, y: cy + Math.sin(ang) * ry, front: Math.sin(ang) > 0 };
        });
        var tag = function(p2) {
          var lab2 = "[" + p2.g.n + "]", k = (p2.y - (cy - ry)) / (2 * ry);
          s.text(Math.round(p2.x - lab2.length / 2), p2.y, lab2, p2.g.me ? 15 : mix(rgb(40, 90, 120), rgb(140, 245, 255), k));
        };
        for (var i = 0; i < pos.length; i++) {
          var p = pos[i];
          if (!p.front)
            tag(p);
        }
        this.setLayer(s, "card");
        var name = this.boardName().split("").join(" ");
        s.center(10, name, 15);
        s.center(12, tags.length + " online now", 7);
        this.setLayer(s, "front");
        for (var i = 0; i < pos.length; i++) {
          var p = pos[i];
          if (p.front)
            tag(p);
        }
        this.setLayer(s, "card");
        s.box(18, 16, 44, 5, 5, 0);
        s.fill(19, 17, 42, 3, " ", 7, 0);
        this.setLayer(s, "scene");
        var nameMode = core.mode !== "password" && core.mode !== "success";
        s.text(20, 17, "arriving", 8);
        s.text(30, 17, nameMode ? core.field : core.userName(), nameMode ? 11 : 15);
        if (nameMode)
          this.cursorAt(30 + core.field.length, 17);
        s.text(20, 18, "key", 8);
        s.text(30, 18, core.mode === "password" ? mask(core.field.length) : "", 13);
        if (core.mode === "password")
          this.cursorAt(30 + core.field.length, 18);
        if (core.msg)
          s.text(20, 19, core.msg.substr(0, 40), msgColor(core));
        if (core.mode === "password" || core.mode === "success" && joinAge <= 1.3) {
          var lab = "[" + core.userName() + "?]", px = 40, py = 16;
          if (core.mode === "success") {
            var q = Math.min(1, joinAge / 1.3);
            py = 16 - q * (16 - (cy + ry));
            lab = "[" + core.userName() + "]";
          }
          if (core.ev === "badpass" && core.evAge() < 0.6)
            px += Math.sin(core.evAge() * 40) * 1.5;
          s.text(Math.round(px - lab.length / 2), Math.round(py), lab, core.ev === "badpass" && core.evAge() < 0.8 ? 12 : blink(t, 1.5) ? 13 : 5);
        }
        void SCENE_W;
        void LOWER;
      };
      return OrbitView2;
    })(ComposedView)
  );

  // build/views/pond.js
  var PondView = (
    /** @class */
    (function(_super) {
      __extends(PondView2, _super);
      function PondView2() {
        var _this = _super !== null && _super.apply(this, arguments) || this;
        _this.id = "pond";
        _this.name = "Pond";
        _this.intro = "splash";
        _this.ambient = "water";
        _this.weight = 1;
        _this.tiers = ["full", "lite"];
        _this.skin = { fg: 11, bg: 1, title: 15, hiFg: 0, hiBg: 3, barFg: 11 };
        _this.depth = { bands: ["scene", "bubbles", "fish", "water", "backdrop"], depths: { scene: 0.08, bubbles: 0.2, fish: 0.5, water: 0.8, backdrop: 1 } };
        _this.sounds = {
          key: [{ w: "SIN", f: 1800, ms: 25 }, { w: "SIN", f: 900, ms: 20 }],
          badpass: [{ w: "SAW", f: 200, ms: 60 }, { w: "SAW", f: 140, ms: 160 }],
          success: [{ w: "SIN", f: 392, ms: 200 }, { w: "SIN", f: 494, ms: 200 }, { w: "SIN", f: 587, ms: 400 }]
        };
        _this.fish = [];
        _this.rings = [];
        _this.bubbles = [];
        return _this;
      }
      PondView2.prototype.onReset = function() {
        this.fish = [{ y: 5, sp: 0.9, dir: 1, col: rgb(255, 150, 40) }, { y: 11, sp: 0.6, dir: -1, col: rgb(255, 80, 70) }, { y: 15, sp: 0.75, dir: 1, col: rgb(240, 205, 70) }, { y: 8, sp: 0.5, dir: -1, col: rgb(230, 240, 250) }, { y: 13, sp: 1.1, dir: 1, col: rgb(80, 220, 200) }];
        this.rings = [];
        this.bubbles = [];
      };
      PondView2.prototype.onEvent = function(e, ctx) {
        var now = ctx.rt.clock.now(), core = ctx.core;
        if (e === "key") {
          this.rings.push([8 + Math.floor(this.rnd() * 64), 5 + Math.floor(this.rnd() * 11), now]);
          this.bubbles.push({ x: 10 + Math.floor(this.rnd() * 60), at: now, ch: core.mode === "password" ? "*" : core.field.slice(-1) });
        }
        if (e === "badpass")
          for (var i = 0; i < 4; i++)
            this.rings.push([10 + Math.floor(this.rnd() * 60), 5 + Math.floor(this.rnd() * 10), now + i * 100]);
      };
      PondView2.prototype.waterAt = function(y) {
        return mix(rgb(24, 96, 128), rgb(4, 28, 60), Math.max(0, Math.min(1, (y - 2) / 16)));
      };
      PondView2.prototype.backdrop = function(g, t, ctx) {
        var full = this.full();
        for (var y = 0; y < g.rows - 2; y++) {
          var sy = y - this.top;
          if (sy < 2) {
            g.fill(0, y, g.cols, 1, " ", 7, 0);
            continue;
          }
          if (sy >= 19) {
            g.fill(0, y, g.cols, 1, SHADE_M, rgb(60, 40, 20), 0);
            continue;
          }
          g.fill(0, y, g.cols, 1, " ", 9, this.waterAt(sy));
        }
        g.curAmbient = true;
        for (var w = 0; w < Math.floor(g.cols * 0.6); w++) {
          var wx = ((w * 17 + Math.floor(full ? t * 2 : 0) * (w % 2 ? 1 : -1)) % g.cols + g.cols) % g.cols, wy = this.top + 3 + w * 7 % 16;
          if (wy < this.top + 19)
            g.put(wx, wy, "~", rgb(90, 170, 200));
        }
        void ctx;
      };
      PondView2.prototype.drawScene = function(s, t, ctx) {
        var core = ctx.core, full = this.full(), succ = this.successAge(), now = ctx.rt.clock.now();
        this.setLayer(s, "water");
        s.text(2, 0, this.boardName(), 10);
        s.text(SCENE_W - 7, 0, clock(now), 8);
        var pads = [[6, 4], [62, 6], [20, 15], [70, 15]];
        for (var i = 0; i < pads.length; i++) {
          var p = pads[i];
          s.text(p[0], p[1], LOWER + FULL + FULL + LOWER, rgb(50, 150, 60));
          s.text(p[0] + 1, p[1] + 1, UPPER + UPPER, rgb(36, 110, 46));
        }
        s.put(63, 5, "*", rgb(255, 120, 200));
        this.rings = this.rings.filter(function(r2) {
          return now - r2[2] < 1e3;
        });
        for (var ri = 0; ri < this.rings.length; ri++) {
          var r = this.rings[ri], age = (now - r[2]) / 1e3;
          if (age < 0)
            continue;
          var rad = 1 + age * 8;
          for (var a = 0; a < Math.PI * 2; a += 0.25)
            s.put(r[0] + Math.cos(a) * rad, r[1] + Math.sin(a) * rad / 2.2, age < 0.5 ? "o" : "\xFA", mix(rgb(200, 240, 255), rgb(90, 170, 200), age));
        }
        this.setLayer(s, "fish");
        for (var f = 0; f < this.fish.length; f++) {
          var fi = this.fish[f];
          var fx = void 0, fy = void 0, right = void 0;
          if (succ > 0) {
            var ang = f * 1.256 + succ * 1.5, k = Math.min(1, succ);
            fx = 40 + Math.cos(ang) * 16 * k;
            fy = 10 + Math.sin(ang) * 5 * k;
            right = Math.sin(ang) < 0;
          } else {
            fx = ((fi.dir > 0 ? t * fi.sp * 6 : -t * fi.sp * 6) + f * 19) % (SCENE_W + 8);
            if (fx < 0)
              fx += SCENE_W + 8;
            fx -= 4;
            fy = fi.y + Math.round(Math.sin(t + f) * (full ? 1 : 0));
            right = fi.dir > 0;
          }
          s.text(fx, fy, right ? "><>" : "<><", fi.col);
        }
        this.setLayer(s, "bubbles");
        this.bubbles = this.bubbles.filter(function(b) {
          return now - b.at < 2200;
        });
        for (var bi = 0; bi < this.bubbles.length; bi++) {
          var bb = this.bubbles[bi], by = 17 - (now - bb.at) / 1e3 * 7;
          if (by > 2)
            s.text(bb.x, by, "(" + bb.ch + ")", 15);
        }
        if (succ > 0.8)
          s.center(10, " welcome back, " + core.userName() + " ", 15);
        this.setLayer(s, "scene");
        s.fill(0, 19, SCENE_W, 1, UPPER, 1, 6);
        s.fill(0, 20, SCENE_W, 3, SHADE_M, 6, 0);
        for (var pz = 4; pz < SCENE_W; pz += 12)
          s.put(pz, 19, FULL, 6);
        s.box(20, 19, 40, 4, 14, 0);
        s.fill(21, 20, 38, 2, " ", 7, 0);
        var nameMode = core.mode !== "password" && core.mode !== "success";
        s.text(22, 20, "name", 8);
        s.text(28, 20, nameMode ? core.field.substr(0, 28) : core.userName(), nameMode ? 11 : 15);
        if (nameMode)
          this.cursorAt(28 + Math.min(28, core.field.length), 20);
        s.text(22, 21, core.mode === "password" ? "pass" : "", 8);
        if (core.mode === "password") {
          s.text(28, 21, mask(Math.min(28, core.field.length)), 13);
          this.cursorAt(28 + Math.min(28, core.field.length), 21);
        } else if (core.msg)
          s.text(22, 21, core.msg.substr(0, 36), msgColor(core));
      };
      return PondView2;
    })(ComposedView)
  );

  // build/views/neon.js
  var BRICK = rgb(74, 32, 28);
  var PINK = rgb(255, 80, 200);
  var RAIN_HI = rgb(150, 180, 220);
  var RAIN_LO = rgb(80, 105, 160);
  var NeonView = (
    /** @class */
    (function(_super) {
      __extends(NeonView2, _super);
      function NeonView2() {
        var _this = _super !== null && _super.apply(this, arguments) || this;
        _this.id = "neon";
        _this.name = "Neon Rain";
        _this.intro = "neonflicker";
        _this.ambient = "rain";
        _this.weight = 1;
        _this.tiers = ["full", "lite"];
        _this.skin = { fg: 13, bg: 0, title: 15, hiFg: 15, hiBg: 5, barFg: 13 };
        _this.depth = { bands: ["scene", "rain", "panel", "sign", "backdrop"], depths: { scene: 0.08, rain: 0.12, panel: 0.4, sign: 0.6, backdrop: 1 } };
        _this.sounds = {
          success: [{ w: "SAW", f: 120, ms: 350 }, { w: "SIN", f: 660, ms: 120 }]
        };
        _this.drops = [];
        _this.dead = -1;
        _this.deadUntil = 0;
        _this.buzzers = [];
        _this.word = "";
        return _this;
      }
      NeonView2.prototype.onReset = function(ctx) {
        this.drops = [];
        for (var i = 0; i < Math.floor(ctx.size.cols * ctx.size.rows / 25); i++)
          this.drops.push([Math.floor(this.rnd() * ctx.size.cols), Math.floor(this.rnd() * ctx.size.rows), 0.6 + this.rnd()]);
        this.buzzers = ctx.rt.board.onlineNames().slice(0, 4).map(function(n) {
          return n.toUpperCase();
        });
        if (!this.buzzers.length)
          this.buzzers = ["SYSOP"];
        this.word = this.boardName().substr(0, 10);
        this.dead = -1;
        this.deadUntil = 0;
      };
      NeonView2.prototype.onEvent = function(e) {
        void e;
      };
      NeonView2.prototype.signX = function() {
        return Math.floor((SCENE_W - bigWordWidth(this.word) - 4) / 2);
      };
      NeonView2.prototype.backdrop = function(g, t, ctx) {
        var sx = this.left + this.signX() + Math.floor((bigWordWidth(this.word) + 4) / 2), sy = this.top + 4;
        var brickCol = function(x3, y2) {
          var d = Math.max(0, y2 - sy - 4) / 6 + Math.max(0, Math.abs(x3 - sx) - 31) / 8;
          return mix(mix(BRICK, PINK, 0.55), BRICK, Math.min(1, d));
        };
        var floor = this.top + 22;
        for (var y = 0; y < floor; y++)
          for (var x2 = 0; x2 < g.cols; x2++) {
            if (y % 2 === 0)
              g.put(x2, y, H_LINE, brickCol(x2, y));
            else if (x2 % 6 === 3)
              g.put(x2, y, V_LINE, brickCol(x2, y));
            else if (y % 2 === 0 && x2 % 6 === 0)
              g.put(x2, y, V_LINE, brickCol(x2, y));
          }
        for (var pv = 0; pv < g.cols; pv++)
          g.put(pv, floor, SHADE_L, mix(rgb(34, 44, 76), PINK, 0.55 * Math.max(0, 1 - Math.abs(pv - sx) / 34)), 0);
        for (var y = floor + 1; y < g.rows - 2; y++)
          g.fill(0, y, g.cols, 1, SHADE_L, rgb(28, 34, 60));
        void t;
        void ctx;
      };
      NeonView2.prototype.drawScene = function(s, t, ctx) {
        var core = ctx.core, full = this.full(), succ = this.successAge(), now = ctx.rt.clock.now();
        var sx = this.signX(), sw = bigWordWidth(this.word) + 4;
        if (now > this.deadUntil) {
          this.dead = this.rnd() < 0.5 ? Math.floor(this.rnd() * this.word.length) : -1;
          this.deadUntil = now + 300 + this.rnd() * 2500;
        }
        this.setLayer(s, "sign");
        s.fill(sx, 1, sw, 7, " ", 0, 0);
        s.box(sx, 1, sw, 7, 5, 0);
        var dead = this.dead;
        bigWord(s, this.word, sx + 2, 2, function(x2) {
          var li = Math.floor((x2 - sx - 2) / 6);
          return li === dead ? rgb(70, 18, 60) : full && li === dead + 1 && Math.floor(t * 9) % 2 === 0 ? rgb(255, 220, 250) : PINK;
        });
        for (var c = 0; c < sw; c++)
          s.put(sx + c, 8, UPPER, c % 3 ? rgb(60, 60, 70) : rgb(110, 110, 120));
        this.setLayer(s, "panel");
        s.fill(28, 10, 24, 12, " ", 7, 0);
        s.box(28, 10, 24, 12, 8, 0, true);
        var open = succ > 0.8 ? Math.min(22, Math.floor((succ - 0.8) * 20)) : 0;
        s.text(31, 11, "B U Z Z E R", 14);
        var list = this.buzzers.slice(), me = core.userName() ? core.userName().toUpperCase().substr(0, 12) : "";
        if (me && list.indexOf(me) < 0)
          list.push(me);
        for (var i = 0; i < list.length && i < 5; i++) {
          var lit = me && list[i] === me;
          s.put(31, 13 + i, SQUARE, lit ? core.ev === "badpass" && core.evAge() < 0.8 ? 12 : succ > 0 || Math.floor(t * 2) % 2 === 0 ? 10 : 2 : 8);
          s.text(33, 13 + i, list[i], lit ? 15 : 7);
        }
        this.setLayer(s, "scene");
        var nameMode = core.mode !== "password" && core.mode !== "success";
        s.text(31, 18, "CALL", 8);
        s.text(36, 18, nameMode ? core.field.substr(0, 14) : core.userName().substr(0, 14), nameMode ? 11 : 15);
        if (nameMode)
          this.cursorAt(36 + Math.min(14, core.field.length), 18);
        s.text(31, 19, "CODE", 8);
        s.text(36, 19, core.mode === "password" ? mask(Math.min(14, core.field.length)) : "", 13);
        if (core.mode === "password")
          this.cursorAt(36 + Math.min(14, core.field.length), 19);
        if (core.msg)
          s.text(31, 20, core.msg.substr(0, 20), msgColor(core));
        if (open) {
          s.fill(29, 11, Math.min(22, open), 10, FULL, 14);
          if (open > 14)
            s.text(33, 15, "BZZZT. COME UP.", 0, 14);
        }
        this.setLayer(s, "rain");
        s.curAmbient = true;
        if (full)
          for (var d = 0; d < this.drops.length; d++) {
            var dr = this.drops[d];
            var dy = Math.floor((dr[1] + t * 14 * dr[2]) % SCENE_H), dx = (dr[0] + Math.floor(dy / 3)) % SCENE_W;
            var inside = dx >= 28 && dx < 52 && dy >= 10 && dy < 22, onSign = dx >= sx && dx < sx + sw && dy >= 1 && dy < 8;
            if (inside || onSign)
              continue;
            if (dy >= 21)
              s.put(dx, 22, ".", RAIN_HI);
            else
              s.put(dx, dy, "/", dr[2] > 1.2 ? RAIN_HI : RAIN_LO);
          }
        s.curAmbient = false;
        void SHADE_M;
      };
      return NeonView2;
    })(ComposedView)
  );

  // build/views/lighthouse.js
  var LAMP_X = 9;
  var LAMP_Y = 3;
  var SEA_TOP = 13;
  var SEA_BOTTOM = 18;
  var SIGN_X = 42;
  var SIGN_Y = 16;
  var SIGN_W = 37;
  var SIGN_BOTTOM = SIGN_Y + 6;
  var SIGN_ANGLE = 0.66;
  var BEAM_W = 0.12;
  function angleFrom(x2, y) {
    return Math.atan2(y - LAMP_Y, (x2 - LAMP_X) * 0.5);
  }
  var LighthouseView = (
    /** @class */
    (function(_super) {
      __extends(LighthouseView2, _super);
      function LighthouseView2() {
        var _this = _super !== null && _super.apply(this, arguments) || this;
        _this.id = "lighthouse";
        _this.name = "Lighthouse";
        _this.intro = "foghorn";
        _this.ambient = "sea";
        _this.weight = 1;
        _this.tiers = ["full", "lite", "static"];
        _this.skin = { fg: 7, bg: 0, title: 15, hiFg: 0, hiBg: 3, barFg: 11 };
        _this.depth = { bands: ["scene", "spray", "tower", "sea", "backdrop"], depths: { scene: 0.08, spray: 0.2, tower: 0.4, sea: 0.7, backdrop: 1 } };
        _this.sounds = {
          key: [{ w: "SIN", f: 1200, ms: 15 }],
          badpass: [{ w: "SAW", f: 70, ms: 400 }],
          success: [{ w: "SIN", f: 110, ms: 600 }, { w: "SIN", f: 165, ms: 600 }]
        };
        _this.stars = [];
        _this.waveAt = -1;
        _this.center = 0.3;
        return _this;
      }
      LighthouseView2.prototype.onReset = function() {
        this.stars = [];
        for (var i = 0; i < 45; i++)
          this.stars.push([14 + Math.floor(this.rnd() * 66), Math.floor(this.rnd() * 11), this.rnd()]);
        this.waveAt = -1;
      };
      LighthouseView2.prototype.onEvent = function(e, ctx) {
        if (e === "badpass")
          this.waveAt = ctx.rt.clock.now();
      };
      LighthouseView2.prototype.seaColor = function(y) {
        return mix(rgb(20, 60, 100), rgb(4, 18, 40), (y - SEA_TOP) / (SEA_BOTTOM - SEA_TOP));
      };
      LighthouseView2.prototype.backdrop = function(g, t, ctx) {
        var drift = this.full() ? t * 1.5 : 0;
        for (var y = 0; y < g.rows - 2; y++) {
          var sy = y - this.top;
          if (sy >= SEA_TOP && sy <= SEA_BOTTOM)
            g.fill(0, y, g.cols, 1, " ", 7, this.seaColor(sy));
          else if (sy > SEA_BOTTOM)
            g.fill(0, y, g.cols, 1, SHADE_D, rgb(40, 36, 34), 0);
        }
        g.curAmbient = true;
        for (var x2 = 0; x2 < g.cols; x2++)
          if ((x2 * 7 + Math.floor(drift)) % 5 < 3)
            g.put(x2, this.top + SEA_TOP - 1, SHADE_L, rgb(70, 80, 90));
        void ctx;
      };
      LighthouseView2.prototype.drawScene = function(s, t, ctx) {
        var core = ctx.core, full = this.full(), still = this.still(), succ = this.successAge(), now = ctx.rt.clock.now();
        var nameMode = core.mode !== "password" && core.mode !== "success";
        var sweep = still ? 0.45 : 0.3 + Math.sin(t * 0.45) * 0.45;
        var target = succ >= 0 ? SIGN_ANGLE : sweep;
        this.center = full ? this.center + (target - this.center) * (succ >= 0 ? 0.08 : 1) : target;
        var lit = Math.max(0, 1 - Math.abs(this.center - SIGN_ANGLE) / 0.25);
        this.setLayer(s, "sea");
        for (var i = 0; i < this.stars.length; i++) {
          var st = this.stars[i];
          s.put(st[0], st[1], st[2] > 0.8 ? "*" : DOT, st[2] > 0.5 || !full || Math.floor(t * 3 + st[2] * 10) % 4 ? rgb(170, 180, 200) : rgb(80, 90, 110));
        }
        s.curAmbient = true;
        for (var y = 0; y <= SEA_BOTTOM; y++)
          for (var x2 = 12; x2 < SCENE_W; x2++) {
            var d = Math.abs(angleFrom(x2, y) - this.center);
            if (d >= BEAM_W) {
              if (y >= SEA_TOP)
                s.put(x2, y, y === SEA_TOP ? "~" : (x2 * 5 + y * 3 + Math.floor(full ? t * 2 : 0)) % 9 === 0 ? SHADE_L : " ", rgb(60, 110, 150), this.seaColor(y));
              continue;
            }
            var k = 1 - d / BEAM_W;
            if (y < SEA_TOP)
              s.put(x2, y, k > 0.6 ? SHADE_M : SHADE_L, mix(rgb(40, 42, 30), rgb(255, 240, 170), k));
            else
              s.put(x2, y, k > 0.5 ? SHADE_M : SHADE_L, mix(rgb(90, 140, 170), rgb(240, 240, 200), k), this.seaColor(y));
          }
        s.curAmbient = false;
        this.setLayer(s, "tower");
        s.fill(3, 12, 14, 3, SHADE_D, rgb(70, 66, 64), rgb(30, 28, 28));
        s.fill(2, 15, 16, 4, FULL, rgb(44, 42, 42));
        for (var y = 5; y < 12; y++) {
          var red = y % 2 === 0;
          s.fill(7, y, 5, 1, FULL, red ? rgb(200, 40, 40) : rgb(235, 230, 220));
        }
        s.text(6, 4, H_DOUBLE + H_DOUBLE + H_DOUBLE + H_DOUBLE + H_DOUBLE + H_DOUBLE + H_DOUBLE, rgb(120, 120, 130));
        s.fill(8, 2, 3, 2, " ", 7, rgb(40, 40, 50));
        s.put(LAMP_X, LAMP_Y, SQUARE, !full || Math.floor(t * 8) % 2 ? rgb(255, 250, 200) : rgb(255, 220, 120), rgb(40, 40, 50));
        s.text(8, 1, UPPER + UPPER + UPPER, rgb(120, 120, 130));
        if (this.waveAt > 0 && now - this.waveAt < 1400) {
          this.setLayer(s, "spray");
          var age = (now - this.waveAt) / 1400;
          var rise = Math.sin(age * Math.PI);
          for (var x2 = 2; x2 < 22; x2++)
            for (var k = 0; k < 3; k++) {
              var y = 13 - Math.round(rise * (3 + (x2 * 7 + k * 5) % 4)) + k;
              if (y < 13 && this.rnd() < 0.6)
                s.put(x2, y, k === 0 ? "*" : SHADE_L, mix(rgb(240, 245, 255), rgb(120, 160, 190), k / 2));
            }
        }
        this.setLayer(s, "scene");
        s.fill(SIGN_X - 2, SIGN_BOTTOM, SCENE_W - SIGN_X + 2, 1, UPPER, rgb(90, 70, 50));
        var ink = mix(rgb(120, 110, 90), rgb(255, 250, 220), lit), bg = mix(rgb(24, 22, 20), rgb(70, 60, 40), lit);
        s.box(SIGN_X, SIGN_Y, SIGN_W, 6, mix(rgb(110, 100, 80), rgb(230, 220, 180), lit), bg, true);
        s.fill(SIGN_X + 1, SIGN_Y + 1, SIGN_W - 2, 4, " ", 7, bg);
        s.text(SIGN_X + 2, SIGN_Y + 1, succ >= 0 ? "WELCOME HOME, " + core.userName().toUpperCase() : this.boardName() + " HARBOR LOG", succ >= 0 ? rgb(170, 255, 170) : ink, bg);
        s.text(SIGN_X + SIGN_W - 7, SIGN_Y + 1, clock(now), mix(rgb(90, 80, 60), rgb(200, 190, 150), lit), bg);
        s.text(SIGN_X + 2, SIGN_Y + 2, "keeper", mix(rgb(90, 80, 60), rgb(200, 190, 150), lit), bg);
        s.text(SIGN_X + 10, SIGN_Y + 2, nameMode ? core.field.substr(0, 24) : core.userName(), nameMode ? mix(rgb(150, 140, 110), rgb(255, 255, 230), lit) : ink, bg);
        if (nameMode)
          this.cursorAt(SIGN_X + 10 + Math.min(24, core.field.length), SIGN_Y + 2);
        s.text(SIGN_X + 2, SIGN_Y + 3, core.mode === "password" ? "watch" : "", mix(rgb(90, 80, 60), rgb(200, 190, 150), lit), bg);
        if (core.mode === "password") {
          s.text(SIGN_X + 10, SIGN_Y + 3, mask(Math.min(24, core.field.length)), ink, bg);
          this.cursorAt(SIGN_X + 10 + Math.min(24, core.field.length), SIGN_Y + 3);
        }
        if (core.msg)
          s.text(SIGN_X + 2, SIGN_Y + 4, core.msg.substr(0, SIGN_W - 4), msgColor(core), bg);
      };
      return LighthouseView2;
    })(ComposedView)
  );

  // build/views/switchboard.js
  var LINES = ["CHAT", "MAIL", "DOORS", "FILES", "RADIO", "SYSOP"];
  var JACKS = 10;
  var JACK_X = 14;
  var JACK_STEP = 6;
  var LINE_Y = 2;
  var RACK_Y = 14;
  var WOOD2 = rgb(96, 62, 34);
  var PANEL = rgb(32, 30, 28);
  var AMBER2 = rgb(255, 170, 40);
  var DIM = rgb(70, 52, 30);
  var JACK = rgb(130, 122, 112);
  var CORD = rgb(170, 50, 50);
  var GREEN2 = rgb(110, 240, 120);
  function jackX(j) {
    return JACK_X + j * JACK_STEP;
  }
  function lineY(l) {
    return LINE_Y + l * 2;
  }
  var SwitchboardView = (
    /** @class */
    (function(_super) {
      __extends(SwitchboardView2, _super);
      function SwitchboardView2() {
        var _this = _super !== null && _super.apply(this, arguments) || this;
        _this.id = "switchboard";
        _this.name = "Switchboard";
        _this.intro = "dialring";
        _this.ambient = "office";
        _this.weight = 1;
        _this.tiers = ["full", "lite", "static"];
        _this.skin = { fg: 6, bg: 0, title: 14, hiFg: 0, hiBg: 6, barFg: 14 };
        _this.depth = { bands: ["scene", "cords", "board", "backdrop"], depths: { scene: 0.08, cords: 0.25, board: 0.5, backdrop: 1 } };
        _this.sounds = {
          key: [{ w: "SQ", f: 1800, ms: 8 }],
          badpass: [{ w: "SQ", f: 500, ms: 50 }, { w: "SQ", f: 350, ms: 120 }],
          success: [{ w: "SIN", f: 440, ms: 180 }, { w: "SIN", f: 480, ms: 180 }, { w: "SIN", f: 660, ms: 300 }]
        };
        _this.busy = [];
        _this.blinkLine = 0;
        _this.nextBlink = 0;
        return _this;
      }
      SwitchboardView2.prototype.onReset = function(ctx) {
        this.busy = [];
        var online = ctx.rt.board.onlineNames().length;
        for (var i = 0; i < Math.min(6, 1 + online); i++)
          this.busy.push([Math.floor(this.rnd() * 5), Math.floor(this.rnd() * JACKS)]);
        this.nextBlink = 0;
      };
      SwitchboardView2.prototype.onEvent = function(e, ctx) {
        void e;
        void ctx;
      };
      SwitchboardView2.prototype.backdrop = function(g, t, ctx) {
        for (var y = 0; y < g.rows - 2; y++)
          g.fill(0, y, g.cols, 1, (y + 3) % 4 === 0 ? SHADE_D : FULL, mix(WOOD2, rgb(50, 32, 16), 0.65), 0);
        void t;
        void ctx;
      };
      SwitchboardView2.prototype.drawScene = function(s, t, ctx) {
        var core = ctx.core, full = this.full(), still = this.still(), succ = this.successAge(), now = ctx.rt.clock.now();
        var nameMode = core.mode !== "password" && core.mode !== "success";
        var len = core.field.length;
        var bad = core.ev === "badpass" && core.evAge() < 1;
        this.setLayer(s, "board");
        s.fill(0, 0, SCENE_W, RACK_Y + 3, " ", 7, PANEL);
        s.box(0, 0, SCENE_W, RACK_Y + 3, mix(WOOD2, rgb(160, 110, 60), 0.5), PANEL, true);
        s.text(2, 0, " " + this.boardName() + " EXCHANGE ", rgb(230, 200, 140), PANEL);
        s.text(SCENE_W - 9, 0, " " + clock(now) + " ", rgb(230, 200, 140), PANEL);
        if (!still && now > this.nextBlink) {
          this.blinkLine = Math.floor(this.rnd() * 5);
          this.nextBlink = now + 1500 + this.rnd() * 4e3;
        }
        for (var l = 0; l < LINES.length; l++) {
          var y = lineY(l), label = LINES[l];
          s.text(3, y, label, rgb(190, 170, 130), PANEL);
          for (var j = 0; j < JACKS; j++) {
            var x2 = jackX(j);
            var lamp = DIM;
            if (succ >= 0)
              lamp = GREEN2;
            else if (bad && l === 1)
              lamp = Math.floor(core.evAge() * 10) % 2 ? rgb(255, 60, 40) : DIM;
            else if (l === 0 && nameMode && j < len)
              lamp = AMBER2;
            else if (l === 1 && core.mode === "password" && j < len)
              lamp = AMBER2;
            else if (l === this.blinkLine && full && Math.floor(t * 4) % 2 === 0 && j === 7)
              lamp = AMBER2;
            s.put(x2, y - 1, lamp === DIM ? BULLET : SQUARE, lamp, PANEL);
            s.put(x2, y, "o", JACK, PANEL);
          }
        }
        s.fill(1, RACK_Y, SCENE_W - 2, 1, H_DOUBLE, mix(WOOD2, rgb(160, 110, 60), 0.5), PANEL);
        for (var j = 0; j < JACKS; j++) {
          s.put(jackX(j), RACK_Y + 1, V_LINE, CORD, PANEL);
          s.put(jackX(j), RACK_Y + 2, UPPER, rgb(200, 190, 170), PANEL);
        }
        this.setLayer(s, "cords");
        for (var i = 0; i < this.busy.length; i++) {
          var b = this.busy[i], l = b[0], j = b[1];
          for (var y = lineY(l) + 1; y <= RACK_Y - 1; y++)
            s.put(jackX(j), y, V_LINE, rgb(60, 60, 72), PANEL);
          s.put(jackX(j), lineY(l), FULL, rgb(60, 60, 72), PANEL);
        }
        var plug = function(l2, j2, col) {
          for (var y2 = lineY(l2) + 1; y2 <= RACK_Y - 1; y2++)
            s.put(jackX(j2), y2, V_LINE, col, PANEL);
          s.put(jackX(j2), lineY(l2), FULL, col, PANEL);
          s.put(jackX(j2), RACK_Y + 1, " ", col, PANEL);
          s.put(jackX(j2), RACK_Y + 2, " ", col, PANEL);
        };
        if (succ >= 0)
          plug(5, Math.min(JACKS - 1, Math.max(0, len)), GREEN2);
        else if (core.mode === "password" && len > 0 && !bad)
          plug(1, Math.min(JACKS - 1, len - 1), CORD);
        this.setLayer(s, "scene");
        s.fill(0, RACK_Y + 3, SCENE_W, 6, FULL, mix(WOOD2, rgb(130, 90, 50), 0.3));
        s.fill(0, RACK_Y + 3, SCENE_W, 1, LOWER, mix(WOOD2, rgb(130, 90, 50), 0.3), PANEL);
        var desk = rgb(26, 22, 18);
        s.fill(14, RACK_Y + 4, 52, 5, " ", 7, desk);
        s.box(13, RACK_Y + 4, 54, 5, rgb(150, 120, 70), desk);
        s.text(15, RACK_Y + 4, succ >= 0 ? " CONNECTED " : bad ? " NO CONNECTION " : nameMode ? " Number, please? " : " One moment... ", succ >= 0 ? GREEN2 : bad ? rgb(255, 90, 60) : rgb(230, 200, 140), desk);
        s.text(15, RACK_Y + 5, "caller", rgb(150, 130, 100), desk);
        s.text(24, RACK_Y + 5, nameMode ? core.field.substr(0, 40) : core.userName(), nameMode ? rgb(255, 220, 150) : rgb(230, 220, 200), desk);
        if (nameMode)
          this.cursorAt(24 + Math.min(40, len), RACK_Y + 5);
        s.text(15, RACK_Y + 6, core.mode === "password" ? "code" : "", rgb(150, 130, 100), desk);
        if (core.mode === "password") {
          s.text(24, RACK_Y + 6, mask(Math.min(40, len)), rgb(255, 220, 150), desk);
          this.cursorAt(24 + Math.min(40, len), RACK_Y + 6);
        }
        if (succ >= 0)
          s.text(24, RACK_Y + 6, "patching you through to the sysop", GREEN2, desk);
        if (core.msg)
          s.text(15, RACK_Y + 7, core.msg.substr(0, 50), msgColor(core), desk);
      };
      return SwitchboardView2;
    })(ComposedView)
  );

  // build/views/marquee.js
  var BULB_ON = rgb(255, 230, 120);
  var BULB_OFF = rgb(110, 80, 20);
  var BOARD = rgb(16, 14, 24);
  var CREAM2 = rgb(250, 240, 210);
  var RED = rgb(240, 60, 70);
  var DOOR_X = 30;
  var DOOR_W = 20;
  var DOOR_Y = 11;
  var DOOR_H = 7;
  var MarqueeView = (
    /** @class */
    (function(_super) {
      __extends(MarqueeView2, _super);
      function MarqueeView2() {
        var _this = _super !== null && _super.apply(this, arguments) || this;
        _this.id = "marquee";
        _this.name = "Marquee";
        _this.intro = "projector";
        _this.ambient = "cinema";
        _this.weight = 1;
        _this.tiers = ["full", "lite", "static"];
        _this.skin = { fg: 13, bg: 0, title: 15, hiFg: 0, hiBg: 5, barFg: 14 };
        _this.depth = { bands: ["scene", "bulbs", "marquee", "backdrop"], depths: { scene: 0.08, bulbs: 0.2, marquee: 0.45, backdrop: 1 } };
        _this.sounds = {
          key: [{ w: "SIN", f: 1500, ms: 12 }],
          badpass: [{ w: "SQ", f: 120, ms: 200 }],
          success: [{ w: "SIN", f: 523, ms: 150 }, { w: "SIN", f: 659, ms: 150 }, { w: "SIN", f: 784, ms: 150 }, { w: "SIN", f: 1046, ms: 350 }]
        };
        _this.doors = [];
        _this.online = 0;
        return _this;
      }
      MarqueeView2.prototype.onReset = function(ctx) {
        this.doors = ctx.rt.board.doorNames().slice(0, 4);
        this.online = ctx.rt.board.onlineNames().length;
      };
      MarqueeView2.prototype.backdrop = function(g, t, ctx) {
        for (var y = 0; y < g.rows - 2; y++) {
          var sy = y - this.top;
          if (sy >= 18)
            g.fill(0, y, g.cols, 1, sy === 18 ? UPPER : SHADE_D, rgb(60, 56, 60), rgb(28, 26, 30));
          else if (sy >= 10)
            g.fill(0, y, g.cols, 1, FULL, rgb(48, 40, 52));
        }
        g.curAmbient = true;
        for (var i = 0; i < 30; i++) {
          var x2 = i * 37 % g.cols, y = i * 13 % Math.max(1, this.top + 9);
          if (y < this.top)
            g.put(x2, y, BULLET, rgb(120, 120, 140));
        }
        void t;
        void ctx;
      };
      MarqueeView2.prototype.drawScene = function(s, t, ctx) {
        var core = ctx.core, full = this.full(), still = this.still(), succ = this.successAge();
        var nameMode = core.mode !== "password" && core.mode !== "success";
        var dark = core.ev === "badpass" && core.evAge() < 0.6;
        var rate = still ? 0 : succ >= 0 ? 24 : full ? 8 : 4;
        var phase = Math.floor(t * rate);
        this.setLayer(s, "marquee");
        s.fill(0, 0, SCENE_W, 10, " ", 7, BOARD);
        var title = this.boardName(), tw = bigWordWidth(title);
        var tx = Math.max(2, Math.floor((SCENE_W - tw) / 2));
        s.center(1, "N O W   S H O W I N G", mix(CREAM2, BOARD, 0.4), BOARD);
        bigWord(s, title.substr(0, 12), tx, 2, function(x3) {
          return dark ? rgb(80, 70, 60) : mix(CREAM2, rgb(255, 200, 120), (x3 + phase) % 12 / 12);
        }, false);
        var line = succ >= 0 ? "WELCOME " + core.userName().toUpperCase() : nameMode ? core.field.toUpperCase() : core.userName().toUpperCase() + (core.mode === "password" ? " - ADMIT ONE" : "");
        if (!line)
          line = "TONIGHT: " + (this.doors.length ? this.doors.join(" / ").toUpperCase() : "CHAT, MAIL, GAMES");
        var spaced = "";
        for (var i_1 = 0; i_1 < Math.min(36, line.length); i_1++)
          spaced += line.charAt(i_1) + " ";
        s.center(8, spaced, dark ? rgb(90, 40, 40) : RED, BOARD);
        this.setLayer(s, "bulbs");
        var bulb = function(x3, y2, i2) {
          var on = !dark && (i2 + phase) % 3 === 0;
          s.put(x3, y2, on ? SQUARE : BULLET, on ? BULB_ON : BULB_OFF, BOARD);
        };
        var i = 0;
        for (var x2 = 0; x2 < SCENE_W; x2++)
          bulb(x2, 0, i++);
        for (var y = 1; y < 9; y++)
          bulb(SCENE_W - 1, y, i++);
        for (var x2 = SCENE_W - 1; x2 >= 0; x2--)
          bulb(x2, 9, i++);
        for (var y = 8; y > 0; y--)
          bulb(0, y, i++);
        this.setLayer(s, "scene");
        s.fill(0, 10, SCENE_W, 8, FULL, rgb(48, 40, 52));
        var poster = function(x3, head, body) {
          s.fill(x3, 11, 20, 6, " ", 7, rgb(60, 20, 30));
          s.box(x3, 11, 20, 6, rgb(200, 170, 90), rgb(60, 20, 30));
          s.text(x3 + 2, 12, head, rgb(250, 220, 120), rgb(60, 20, 30));
          for (var k = 0; k < body.length && k < 3; k++)
            s.text(x3 + 2, 13 + k, body[k], rgb(220, 200, 180), rgb(60, 20, 30));
        };
        poster(4, "NOW PLAYING", this.doors.length ? this.doors.slice(0, 3) : ["chat", "mail", "games"]);
        poster(56, "INSIDE TONIGHT", [this.online + " caller" + (this.online === 1 ? "" : "s"), "open all night"]);
        var gap = succ >= 0 ? Math.min(DOOR_W / 2, Math.floor(succ * 6)) : 0;
        for (var y = DOOR_Y; y < DOOR_Y + DOOR_H; y++)
          for (var x2 = DOOR_X; x2 < DOOR_X + DOOR_W; x2++) {
            var inGap = x2 >= DOOR_X + DOOR_W / 2 - gap && x2 < DOOR_X + DOOR_W / 2 + gap;
            if (inGap) {
              s.put(x2, y, y === DOOR_Y + DOOR_H - 1 ? LOWER : " ", rgb(255, 220, 140), rgb(255, 200, 90));
              continue;
            }
            var glass = y > DOOR_Y && y < DOOR_Y + DOOR_H - 2 && x2 !== DOOR_X + DOOR_W / 2 - 1 && x2 !== DOOR_X + DOOR_W / 2;
            s.put(x2, y, glass ? SHADE_M : FULL, glass ? rgb(70, 90, 110) : rgb(120, 90, 40), glass ? rgb(30, 36, 44) : null);
          }
        s.text(DOOR_X + 7, DOOR_Y - 1, succ >= 0 ? "ENTER" : "LOBBY", rgb(255, 230, 120), rgb(48, 40, 52));
        var booth = rgb(24, 20, 28);
        s.fill(22, 18, 36, 5, " ", 7, booth);
        s.box(21, 18, 38, 5, rgb(200, 170, 90), booth);
        s.text(23, 18, " BOX OFFICE ", rgb(250, 220, 120), booth);
        s.text(23, 19, "name", rgb(150, 130, 110), booth);
        s.text(29, 19, nameMode ? core.field.substr(0, 28) : core.userName(), nameMode ? CREAM2 : rgb(200, 190, 170), booth);
        if (nameMode)
          this.cursorAt(29 + Math.min(28, core.field.length), 19);
        s.text(23, 20, core.mode === "password" ? "pass" : "", rgb(150, 130, 110), booth);
        if (core.mode === "password") {
          s.text(29, 20, mask(Math.min(28, core.field.length)), rgb(255, 200, 120), booth);
          this.cursorAt(29 + Math.min(28, core.field.length), 20);
        }
        if (core.msg)
          s.text(23, 21, core.msg.substr(0, 34), msgColor(core), booth);
      };
      return MarqueeView2;
    })(ComposedView)
  );

  // build/views/platform.js
  var TILE_A = rgb(214, 206, 180);
  var TILE_B = rgb(196, 188, 164);
  var GROUT = rgb(150, 142, 120);
  var SIGN_BG = rgb(20, 40, 110);
  var TRAIN_Y = 10;
  var TRAIN_H = 5;
  var TRACK_Y = 15;
  var EDGE_Y = 17;
  var LED_X = 46;
  var LED_W = 32;
  var PlatformView = (
    /** @class */
    (function(_super) {
      __extends(PlatformView2, _super);
      function PlatformView2() {
        var _this = _super !== null && _super.apply(this, arguments) || this;
        _this.id = "platform";
        _this.name = "Platform";
        _this.intro = "arrival";
        _this.ambient = "platform";
        _this.weight = 1;
        _this.tiers = ["full", "lite", "static"];
        _this.skin = { fg: 3, bg: 0, title: 15, hiFg: 0, hiBg: 3, barFg: 11 };
        _this.depth = { bands: ["scene", "train", "wall", "backdrop"], depths: { scene: 0.08, train: 0.3, wall: 0.6, backdrop: 1 } };
        _this.sounds = {
          key: [{ w: "SQ", f: 2200, ms: 8 }],
          badpass: [{ w: "SQ", f: 880, ms: 80 }, { w: "SQ", f: 880, ms: 80 }, { w: "SQ", f: 880, ms: 80 }],
          success: [{ w: "SIN", f: 784, ms: 180 }, { w: "SIN", f: 659, ms: 180 }, { w: "SIN", f: 523, ms: 360 }]
        };
        _this.dest = "";
        _this.msgs = 0;
        _this.aboard = 0;
        return _this;
      }
      PlatformView2.prototype.onReset = function(ctx) {
        var d = ctx.rt.board.doorNames();
        this.dest = (d[0] || "THE ARCADE").toUpperCase();
        this.msgs = ctx.rt.board.newMessageCount();
        this.aboard = ctx.rt.board.onlineNames().length;
      };
      PlatformView2.prototype.backdrop = function(g, t, ctx) {
        for (var y = 0; y < g.rows - 2; y++) {
          var sy = y - this.top;
          if (sy < TRAIN_Y)
            for (var x2 = 0; x2 < g.cols; x2++)
              g.put(x2, y, x2 % 6 === 5 ? SHADE_L : " ", GROUT, (Math.floor(x2 / 6) + sy) % 2 ? TILE_A : TILE_B);
          else if (sy < TRACK_Y)
            g.fill(0, y, g.cols, 1, " ", 7, rgb(14, 14, 18));
          else if (sy < EDGE_Y)
            g.fill(0, y, g.cols, 1, sy === TRACK_Y ? H_DOUBLE : DOT, rgb(90, 90, 100), rgb(24, 22, 24));
          else
            g.fill(0, y, g.cols, 1, sy === EDGE_Y ? SHADE_M : FULL, sy === EDGE_Y ? rgb(230, 190, 30) : rgb(70, 68, 72), sy === EDGE_Y ? rgb(90, 80, 60) : null);
        }
        void t;
        void ctx;
      };
      PlatformView2.prototype.drawScene = function(s, t, ctx) {
        var core = ctx.core, full = this.full(), still = this.still(), succ = this.successAge(), now = ctx.rt.clock.now();
        var nameMode = core.mode !== "password" && core.mode !== "success";
        var bad = core.ev === "badpass" && core.evAge() < 1.5;
        this.setLayer(s, "wall");
        s.fill(0, 3, SCENE_W, 3, " ", 7, SIGN_BG);
        s.fill(0, 3, SCENE_W, 1, UPPER, rgb(230, 230, 240), SIGN_BG);
        s.fill(0, 5, SCENE_W, 1, LOWER, rgb(230, 230, 240), SIGN_BG);
        var spaced = "";
        var nm = this.boardName();
        for (var i = 0; i < nm.length; i++)
          spaced += nm.charAt(i) + " ";
        s.center(4, " " + spaced, rgb(255, 255, 255), SIGN_BG);
        s.text(3, 7, " WAY OUT  ", rgb(240, 240, 240), rgb(30, 110, 50));
        s.text(3, 8, this.aboard + " aboard tonight", GROUT, null);
        s.text(SCENE_W - 20, 8, this.msgs + " new in the mail", GROUT, null);
        s.fill(LED_X - 1, 0, LED_W + 2, 3, " ", 7, rgb(10, 10, 12));
        var led = rgb(255, 150, 30);
        if (bad) {
          if (Math.floor(core.evAge() * 6) % 2 === 0)
            s.text(LED_X, 1, "MIND THE GAP", rgb(255, 60, 40), rgb(10, 10, 12));
        } else if (succ >= 0) {
          s.text(LED_X, 1, this.dest.substr(0, 20), led, rgb(10, 10, 12));
          s.text(LED_X + LED_W - 7, 1, "HERE", rgb(120, 255, 120), rgb(10, 10, 12));
        } else {
          var msg = "NEXT TRAIN  " + this.dest + "  " + clock(now) + "    ";
          var off = still ? 0 : Math.floor(t * (full ? 6 : 3)) % msg.length;
          var shown = "";
          for (var i = 0; i < LED_W; i++)
            shown += msg.charAt((off + i) % msg.length);
          s.text(LED_X, 1, shown, led, rgb(10, 10, 12));
        }
        this.setLayer(s, "train");
        for (var y = TRAIN_Y; y < TRAIN_Y + TRAIN_H; y++)
          s.fill(70, y, 10, 1, " ", 7, rgb(6, 6, 8));
        if (succ < 0) {
          var near = nameMode ? Math.min(0.4, core.field.length * 0.04) : Math.min(1, 0.4 + core.field.length * 0.08);
          var glow = mix(rgb(30, 30, 20), rgb(255, 245, 200), near);
          s.put(74, TRAIN_Y + 2, near > 0.05 ? "\xF9" : " ", glow, rgb(6, 6, 8));
          s.put(77, TRAIN_Y + 2, near > 0.05 ? "\xF9" : " ", glow, rgb(6, 6, 8));
          if (near > 0.5)
            for (var x2 = 60; x2 < 74; x2++)
              s.put(x2, TRAIN_Y + 2, SHADE_L, mix(rgb(6, 6, 8), glow, (near - 0.5) * (x2 - 60) / 14 * 0.6), null);
        } else {
          var k = Math.min(1, succ / 2.2), ease = 1 - (1 - k) * (1 - k) * (1 - k);
          var x0 = Math.round(SCENE_W + 4 - ease * (SCENE_W + 4));
          var body = rgb(200, 30, 30), roof = rgb(150, 150, 160), win = rgb(255, 230, 150);
          for (var car = 0; car < 3; car++) {
            var cx = x0 + car * 28;
            s.fill(cx, TRAIN_Y, 27, 1, UPPER, roof, null);
            s.fill(cx, TRAIN_Y + 1, 27, 3, FULL, body);
            for (var w = 0; w < 4; w++)
              s.fill(cx + 2 + w * 7, TRAIN_Y + 1, 4, 1, SHADE_M, win, rgb(60, 50, 40));
            var open = succ > 2.6 ? Math.min(2, Math.floor((succ - 2.6) * 4)) : 0;
            var dx = cx + 13 - open, dw = 2 + open * 2;
            s.fill(cx + 13, TRAIN_Y + 1, 2, 3, open ? " " : SHADE_D, rgb(120, 20, 20), open ? rgb(255, 235, 180) : null);
            if (open)
              s.fill(dx, TRAIN_Y + 1, dw, 3, " ", 7, rgb(255, 235, 180));
            for (var wh = 0; wh < 4; wh++)
              s.put(cx + 3 + wh * 7, TRAIN_Y + 4, "o", rgb(80, 80, 90), rgb(14, 14, 18));
            if (succ > 3 && car === 1)
              s.text(cx + 3, TRAIN_Y + 2, "WELCOME ABOARD", rgb(255, 240, 200), body);
          }
          if (succ < 2.2) {
            s.put(x0 - 1, TRAIN_Y + 2, "\xF9", rgb(255, 245, 200), null);
            s.put(x0 - 2, TRAIN_Y + 3, "\xF9", rgb(255, 245, 200), null);
          }
        }
        this.setLayer(s, "scene");
        var face = rgb(30, 34, 44);
        s.fill(3, 18, 44, 5, " ", 7, face);
        s.box(2, 18, 46, 5, rgb(120, 140, 170), face);
        s.text(4, 18, " TICKETS ", rgb(200, 220, 255), face);
        s.text(4, 19, "passenger", rgb(130, 150, 180), face);
        s.text(15, 19, nameMode ? core.field.substr(0, 30) : core.userName(), nameMode ? rgb(255, 255, 255) : rgb(210, 220, 230), face);
        if (nameMode)
          this.cursorAt(15 + Math.min(30, core.field.length), 19);
        s.text(4, 20, core.mode === "password" ? "pin" : "", rgb(130, 150, 180), face);
        if (core.mode === "password") {
          s.text(15, 20, mask(Math.min(30, core.field.length)), rgb(255, 230, 150), face);
          this.cursorAt(15 + Math.min(30, core.field.length), 20);
        }
        if (succ >= 0)
          s.text(15, 20, "ticket issued", rgb(120, 255, 120), face);
        if (core.msg)
          s.text(4, 21, core.msg.substr(0, 42), msgColor(core), face);
        s.fill(52, 20, 24, 1, UPPER, rgb(120, 90, 50), null);
        s.fill(52, 21, 24, 1, FULL, rgb(120, 90, 50));
        s.put(53, 22, FULL, rgb(80, 60, 40));
        s.put(74, 22, FULL, rgb(80, 60, 40));
      };
      return PlatformView2;
    })(ComposedView)
  );

  // build/views/darkroom.js
  var TRAY_X = 8;
  var TRAY_Y = 4;
  var TRAY_W = 64;
  var TRAY_H = 12;
  function grain(x2, y) {
    var n = Math.sin(x2 * 12.9898 + y * 78.233) * 43758.5453;
    return n - Math.floor(n);
  }
  var DarkroomView = (
    /** @class */
    (function(_super) {
      __extends(DarkroomView2, _super);
      function DarkroomView2() {
        var _this = _super !== null && _super.apply(this, arguments) || this;
        _this.id = "darkroom";
        _this.name = "Darkroom";
        _this.intro = "shutter";
        _this.ambient = "darkroom";
        _this.weight = 1;
        _this.tiers = ["full", "lite", "static"];
        _this.skin = { fg: 4, bg: 0, title: 12, hiFg: 0, hiBg: 4, barFg: 12 };
        _this.depth = { bands: ["scene", "tray", "bench", "backdrop"], depths: { scene: 0.08, tray: 0.3, bench: 0.6, backdrop: 1 } };
        _this.sounds = {
          key: [{ w: "SIN", f: 1400, ms: 10 }],
          badpass: [{ w: "SAW", f: 160, ms: 90 }, { w: "SAW", f: 120, ms: 200 }],
          success: [{ w: "SQ", f: 2e3, ms: 15 }, { w: "SIN", f: 660, ms: 400 }]
        };
        _this.startedAt = 0;
        _this.sloshAt = -1;
        _this.ripples = [];
        return _this;
      }
      DarkroomView2.prototype.onReset = function(ctx) {
        this.startedAt = ctx.rt.clock.now();
        this.sloshAt = -1;
        this.ripples = [];
      };
      DarkroomView2.prototype.onEvent = function(e, ctx) {
        var now = ctx.rt.clock.now();
        if (e === "badpass")
          this.sloshAt = now;
        if (e === "key")
          this.ripples.push([TRAY_X + 2 + Math.floor(this.rnd() * (TRAY_W - 4)), TRAY_Y + 1 + Math.floor(this.rnd() * (TRAY_H - 2)), now]);
      };
      DarkroomView2.prototype.backdrop = function(g, t, ctx) {
        var lit = this.successAge() >= 0;
        for (var y = 0; y < g.rows - 2; y++)
          g.fill(0, y, g.cols, 1, " ", 7, lit ? rgb(40, 40, 44) : rgb(16, 4, 4));
        void t;
        void ctx;
      };
      DarkroomView2.prototype.drawScene = function(s, t, ctx) {
        var core = ctx.core, full = this.full(), still = this.still(), succ = this.successAge(), now = ctx.rt.clock.now();
        var nameMode = core.mode !== "password" && core.mode !== "success";
        var lit = succ >= 0;
        var safe = function(k) {
          return lit ? mix(rgb(40, 40, 44), rgb(240, 236, 228), k) : mix(rgb(20, 4, 4), rgb(255, 70, 50), k);
        };
        var ink = function(k) {
          return lit ? mix(rgb(230, 226, 218), rgb(20, 20, 24), k) : mix(rgb(120, 20, 16), rgb(255, 120, 90), 1 - k);
        };
        this.setLayer(s, "bench");
        s.fill(0, 0, SCENE_W, 1, "\xC4", safe(0.5));
        for (var p = 0; p < 6; p++) {
          var x2 = 5 + p * 13;
          s.put(x2 + 3, 0, "\xC2", safe(0.7));
          s.fill(x2, 1, 7, 2, SHADE_M, safe(0.35), safe(0.08));
        }
        this.setLayer(s, "tray");
        s.box(TRAY_X - 1, TRAY_Y - 1, TRAY_W + 2, TRAY_H + 2, safe(0.6), safe(0.05));
        s.fill(TRAY_X, TRAY_Y, TRAY_W, TRAY_H, " ", 7, safe(0.1));
        var dev = Math.min(1, (now - this.startedAt) / 7e3 + core.field.length * 0.04 + (core.mode === "password" ? 0.3 : 0));
        var title = this.boardName().substr(0, 10), tw = bigWordWidth(title), tx = TRAY_X + Math.floor((TRAY_W - tw) / 2);
        bigWord(s, title, tx, TRAY_Y + 2, function(x3, y2) {
          var g = grain(x3, y2);
          var k = lit ? 1 : Math.max(0, Math.min(1, (dev - g * 0.8) / 0.4));
          return k <= 0.02 ? safe(0.1) : ink(k);
        }, false);
        var cap = nameMode ? core.field : core.userName();
        s.text(tx, TRAY_Y + 9, cap.substr(0, 40), lit ? rgb(60, 60, 70) : rgb(170, 60, 50), safe(0.1));
        if (nameMode)
          this.cursorAt(tx + Math.min(40, cap.length), TRAY_Y + 9);
        if (core.mode === "password") {
          s.text(tx, TRAY_Y + 10, mask(Math.min(40, core.field.length)), rgb(200, 80, 60), safe(0.1));
          this.cursorAt(tx + Math.min(40, core.field.length), TRAY_Y + 10);
        }
        if (lit)
          s.text(tx, TRAY_Y + 10, "fixed. welcome back, " + core.userName(), rgb(40, 110, 60), safe(0.1));
        s.curAmbient = true;
        var slosh = this.sloshAt > 0 && now - this.sloshAt < 1200 ? 1 - (now - this.sloshAt) / 1200 : 0;
        if (!still)
          for (var x2 = TRAY_X; x2 < TRAY_X + TRAY_W; x2++) {
            var wy = TRAY_Y + 1 + Math.floor((Math.sin(x2 * 0.4 + t * (full ? 2 : 1)) + 1) * (TRAY_H - 3) / 2 * (0.3 + slosh));
            if (this.rnd() < 0.15 + slosh * 0.6)
              s.put(x2, wy, "~", safe(0.3), null);
          }
        this.ripples = this.ripples.filter(function(r2) {
          return now - r2[2] < 900;
        });
        for (var i = 0; i < this.ripples.length; i++) {
          var r = this.ripples[i], age = (now - r[2]) / 900, rad = 1 + age * 6;
          for (var a = 0; a < Math.PI * 2; a += 0.35) {
            var px = r[0] + Math.cos(a) * rad, py = r[1] + Math.sin(a) * rad / 2.2;
            if (py > TRAY_Y && py < TRAY_Y + TRAY_H - 1 && px > TRAY_X && px < TRAY_X + TRAY_W - 1)
              s.put(px, py, age < 0.4 ? "o" : "\xFA", safe(0.35), null);
          }
        }
        s.curAmbient = false;
        this.setLayer(s, "bench");
        s.box(73, 4, 7, 3, safe(0.5), safe(0.05));
        s.text(74, 5, clock(now), lit ? rgb(60, 200, 90) : rgb(255, 90, 60), safe(0.05));
        var labels = ["DEV", "STOP", "FIX"];
        for (var b = 0; b < 3; b++) {
          var y = 8 + b * 3;
          s.text(74, y, UPPER + UPPER + UPPER + UPPER, safe(0.45));
          s.text(74, y + 1, labels[b], lit && b === 2 ? rgb(40, 140, 70) : safe(0.6), safe(0.15));
        }
        s.put(73, 16, V_LINE, safe(0.4));
        s.put(79, 16, V_LINE, safe(0.4));
        s.fill(0, 17, SCENE_W, 1, UPPER, safe(0.35), safe(0.05));
        s.fill(0, 18, SCENE_W, 5, SHADE_D, safe(0.2), safe(0.04));
        s.fill(TRAY_X, 18, TRAY_W, 4, " ", 7, safe(0.08));
        s.box(TRAY_X - 1, 18, TRAY_W + 2, 5, safe(0.55), safe(0.08));
        s.text(TRAY_X + 1, 18, lit ? " LIGHTS ON " : " SAFELIGHT ON ", lit ? rgb(255, 240, 200) : rgb(255, 90, 60), safe(0.08));
        s.text(TRAY_X + 2, 19, nameMode ? "write your name on the print and press Enter" : core.mode === "password" ? "now the password, under it" : "the print is fixed", safe(0.7), safe(0.08));
        if (core.msg)
          s.text(TRAY_X + 2, 20, core.msg.substr(0, TRAY_W - 4), core.msgKind === "bad" ? rgb(255, 110, 80) : core.msgKind === "ok" ? lit ? rgb(40, 140, 70) : rgb(255, 170, 120) : safe(0.8), safe(0.08));
        s.text(TRAY_X + 2, 21, "developer " + Math.round(dev * 100) + "%", safe(0.5), safe(0.08));
        void SHADE_L;
        void LOWER;
        void FULL;
      };
      return DarkroomView2;
    })(ComposedView)
  );

  // build/views/campfire.js
  var FIRE_X = 40;
  var FIRE_BASE = 16;
  var FIRE_W = 9;
  var FIRE_H = 8;
  var SIGN_X2 = 54;
  var SIGN_Y2 = 11;
  var SIGN_W2 = 25;
  var PINE = rgb(10, 42, 22);
  var PINE_LIT = rgb(60, 70, 30);
  var GROUND = rgb(40, 32, 22);
  var CampfireView = (
    /** @class */
    (function(_super) {
      __extends(CampfireView2, _super);
      function CampfireView2() {
        var _this = _super !== null && _super.apply(this, arguments) || this;
        _this.id = "campfire";
        _this.name = "Campfire";
        _this.intro = "match";
        _this.ambient = "fire";
        _this.weight = 1;
        _this.tiers = ["full", "lite", "static"];
        _this.skin = { fg: 6, bg: 0, title: 14, hiFg: 0, hiBg: 6, barFg: 14 };
        _this.depth = { bands: ["scene", "sparks", "fire", "trees", "backdrop"], depths: { scene: 0.08, sparks: 0.18, fire: 0.35, trees: 0.65, backdrop: 1 } };
        _this.sounds = {
          key: [{ w: "SQ", f: 3e3, ms: 6 }],
          badpass: [{ w: "SAW", f: 110, ms: 250 }],
          success: [{ w: "SIN", f: 330, ms: 200 }, { w: "SIN", f: 415, ms: 200 }, { w: "SIN", f: 494, ms: 400 }]
        };
        _this.stars = [];
        _this.sparks = [];
        return _this;
      }
      CampfireView2.prototype.onReset = function() {
        this.stars = [];
        this.sparks = [];
        for (var i = 0; i < 50; i++)
          this.stars.push([Math.floor(this.rnd() * SCENE_W), Math.floor(this.rnd() * 9), this.rnd()]);
      };
      CampfireView2.prototype.onEvent = function(e, ctx) {
        var now = ctx.rt.clock.now();
        if (e === "key")
          for (var i = 0; i < 3; i++)
            this.sparks.push({ x: FIRE_X - 3 + this.rnd() * 6, y: FIRE_BASE - 4 - this.rnd() * 3, vx: (this.rnd() - 0.5) * 3, at: now });
      };
      CampfireView2.prototype.pine = function(s, cx, base, h, lit) {
        for (var r = 0; r < h; r++) {
          var w = 1 + Math.floor(r * 2.2 / 2) * 2 + r % 2;
          var y = base - h + 1 + r;
          s.fill(cx - Math.floor(w / 2), y, w, 1, r % 3 === 2 ? SHADE_D : FULL, mix(PINE, PINE_LIT, lit * (1 - r / h) * 0.6));
        }
        s.put(cx, base + 1, FULL, rgb(50, 36, 24));
      };
      CampfireView2.prototype.backdrop = function(g, t, ctx) {
        for (var y = 0; y < g.rows - 2; y++) {
          var sy = y - this.top;
          if (sy >= 17)
            g.fill(0, y, g.cols, 1, sy === 17 ? UPPER : SHADE_L, sy === 17 ? GROUND : rgb(28, 24, 18), sy === 17 ? 0 : GROUND);
        }
        g.curAmbient = true;
        for (var i = 0; i < 40; i++) {
          var x2 = i * 29 % g.cols, y = i * 11 % Math.max(1, this.top + 8);
          if (y < this.top)
            g.put(x2, y, DOT, rgb(140, 140, 160));
        }
        void t;
        void ctx;
      };
      CampfireView2.prototype.drawScene = function(s, t, ctx) {
        var core = ctx.core, full = this.full(), still = this.still(), succ = this.successAge(), now = ctx.rt.clock.now();
        var nameMode = core.mode !== "password" && core.mode !== "success";
        var gutter = core.ev === "badpass" && core.evAge() < 1.2 ? 0.35 : 1;
        var flare = succ >= 0 ? 1.35 : gutter;
        var flick = still ? 1 : 0.85 + 0.15 * Math.sin(t * 9) * Math.sin(t * 5.3);
        this.setLayer(s, "trees");
        for (var i = 0; i < this.stars.length; i++) {
          var st = this.stars[i];
          s.put(st[0], st[1], st[2] > 0.85 ? "*" : DOT, !full || st[2] > 0.4 || Math.floor(t * 2 + st[2] * 20) % 3 ? rgb(190, 190, 210) : rgb(90, 90, 110));
        }
        s.text(68, 1, "(", rgb(230, 230, 200));
        s.put(69, 1, FULL, rgb(230, 230, 200));
        var trees = [[5, 15, 11], [15, 16, 8], [25, 14, 7], [63, 13, 6], [72, 15, 10], [78, 14, 7]];
        for (var i = 0; i < trees.length; i++) {
          var tr = trees[i];
          this.pine(s, tr[0], tr[1], tr[2], Math.max(0, 1 - Math.abs(tr[0] - FIRE_X) / 40) * flare);
        }
        for (var y = 17; y < 23; y++)
          for (var x2 = 0; x2 < SCENE_W; x2++) {
            var d = Math.sqrt((x2 - FIRE_X) / 2 * ((x2 - FIRE_X) / 2) + (y - FIRE_BASE) * (y - FIRE_BASE));
            var k = Math.max(0, 1 - d / 14) * flare * flick;
            s.put(x2, y, y === 17 ? UPPER : k > 0.5 ? SHADE_M : SHADE_L, mix(GROUND, rgb(220, 120, 40), k * 0.8), mix(rgb(28, 24, 18), rgb(90, 50, 20), k * 0.6));
          }
        this.setLayer(s, "fire");
        s.fill(FIRE_X - 6, FIRE_BASE + 1, 13, 1, UPPER, rgb(110, 70, 30), rgb(60, 36, 16));
        s.fill(FIRE_X - 5, FIRE_BASE + 2, 11, 1, FULL, rgb(80, 50, 24));
        s.curAmbient = true;
        for (var y = FIRE_BASE - FIRE_H; y <= FIRE_BASE; y++)
          for (var x2 = FIRE_X - FIRE_W; x2 <= FIRE_X + FIRE_W; x2++) {
            var dx = (x2 - FIRE_X) / FIRE_W, dy = (FIRE_BASE - y) / FIRE_H;
            var shape = Math.max(0, 1 - dx * dx * (1 + dy * 2.5) - dy * dy * 0.9);
            var n = still ? 0.6 : this.rnd();
            var k = shape * (0.5 + 0.7 * n) * flare * flick;
            if (k < 0.12)
              continue;
            var ch = k > 0.8 ? FULL : k > 0.55 ? SHADE_D : k > 0.3 ? SHADE_M : SHADE_L;
            var col = k > 0.9 ? rgb(255, 250, 200) : mix(rgb(200, 30, 10), rgb(255, 210, 60), Math.min(1, k));
            s.put(x2, y, ch, col, mix(rgb(28, 24, 18), rgb(120, 30, 10), Math.min(1, k) * 0.5));
          }
        this.setLayer(s, "sparks");
        if (full && this.rnd() < 0.5 * flare)
          this.sparks.push({ x: FIRE_X - 2 + this.rnd() * 4, y: FIRE_BASE - 5, vx: (this.rnd() - 0.5) * 2, at: now });
        this.sparks = this.sparks.filter(function(p2) {
          return now - p2.at < 1600;
        });
        for (var i = 0; i < this.sparks.length; i++) {
          var p = this.sparks[i], age = (now - p.at) / 1e3;
          s.put(p.x + p.vx * age + Math.sin(age * 7 + p.x) * 0.8, p.y - age * 5, age < 0.6 ? BULLET : DOT, mix(rgb(255, 220, 90), rgb(120, 50, 20), age / 1.6));
        }
        s.curAmbient = false;
        this.setLayer(s, "scene");
        var glow = Math.min(1, 0.55 + 0.45 * flare * flick);
        var board = mix(rgb(30, 22, 14), rgb(90, 62, 30), glow), edge = mix(rgb(90, 70, 40), rgb(210, 160, 90), glow), paper = mix(rgb(120, 110, 90), rgb(240, 225, 190), glow);
        s.fill(SIGN_X2, SIGN_Y2, SIGN_W2, 7, " ", 7, board);
        s.box(SIGN_X2, SIGN_Y2, SIGN_W2, 7, edge, board);
        s.put(SIGN_X2 + 12, SIGN_Y2 + 7, V_DOUBLE, edge);
        s.put(SIGN_X2 + 12, SIGN_Y2 + 8, V_DOUBLE, edge);
        s.text(SIGN_X2 + 2, SIGN_Y2 + 1, succ >= 0 ? "WELCOME TO THE CIRCLE" : "TRAIL REGISTER", succ >= 0 ? rgb(170, 255, 170) : paper, board);
        s.text(SIGN_X2 + 2, SIGN_Y2 + 2, this.boardName().substr(0, SIGN_W2 - 4), mix(paper, board, 0.4), board);
        s.text(SIGN_X2 + 2, SIGN_Y2 + 3, "hiker", mix(paper, board, 0.4), board);
        s.text(SIGN_X2 + 8, SIGN_Y2 + 3, nameMode ? core.field.substr(0, 15) : core.userName().substr(0, 15), paper, board);
        if (nameMode)
          this.cursorAt(SIGN_X2 + 8 + Math.min(15, core.field.length), SIGN_Y2 + 3);
        s.text(SIGN_X2 + 2, SIGN_Y2 + 4, core.mode === "password" ? "word" : "", mix(paper, board, 0.4), board);
        if (core.mode === "password") {
          s.text(SIGN_X2 + 8, SIGN_Y2 + 4, mask(Math.min(15, core.field.length)), rgb(255, 200, 120), board);
          this.cursorAt(SIGN_X2 + 8 + Math.min(15, core.field.length), SIGN_Y2 + 4);
        }
        if (core.msg)
          s.text(SIGN_X2 + 2, SIGN_Y2 + 5, core.msg.substr(0, SIGN_W2 - 4), msgColor(core), board);
        s.fill(22, 19, 6, 1, FULL, rgb(90, 62, 36));
        s.fill(21, 20, 7, 1, FULL, rgb(70, 48, 28));
      };
      return CampfireView2;
    })(ComposedView)
  );

  // build/views/storm.js
  var WIN_X = 8;
  var WIN_Y = 1;
  var WIN_W = 64;
  var WIN_H = 15;
  var SKY = rgb(10, 12, 26);
  var HILL = rgb(16, 20, 30);
  var FRAME = rgb(70, 50, 36);
  var StormView = (
    /** @class */
    (function(_super) {
      __extends(StormView2, _super);
      function StormView2() {
        var _this = _super !== null && _super.apply(this, arguments) || this;
        _this.id = "storm";
        _this.name = "Storm";
        _this.intro = "thunder";
        _this.ambient = "storm";
        _this.weight = 1;
        _this.tiers = ["full", "lite", "static"];
        _this.skin = { fg: 7, bg: 0, title: 15, hiFg: 0, hiBg: 4, barFg: 11 };
        _this.depth = { bands: ["scene", "rain", "window", "backdrop"], depths: { scene: 0.08, rain: 0.22, window: 0.5, backdrop: 1 } };
        _this.sounds = {
          key: [{ w: "SIN", f: 1e3, ms: 10 }],
          badpass: [{ w: "SAW", f: 60, ms: 500 }],
          success: [{ w: "SIN", f: 392, ms: 250 }, { w: "SIN", f: 523, ms: 500 }]
        };
        _this.flashAt = -1e4;
        _this.nextFlash = 0;
        _this.boltX = 30;
        _this.lean = 0;
        _this.lights = [];
        return _this;
      }
      StormView2.prototype.onReset = function(ctx) {
        this.nextFlash = ctx.rt.clock.now() + 2500 + this.rnd() * 5e3;
        this.flashAt = -1e4;
        this.lean = 0;
        this.lights = [];
        for (var i = 0; i < 12; i++)
          this.lights.push([WIN_X + 2 + Math.floor(this.rnd() * (WIN_W - 4)), WIN_Y + 9 + Math.floor(this.rnd() * 3), this.rnd()]);
      };
      StormView2.prototype.onEvent = function(e, ctx) {
        var now = ctx.rt.clock.now();
        if (e === "badpass") {
          this.flashAt = now;
          this.boltX = WIN_X + 4 + Math.floor(this.rnd() * (WIN_W - 8));
        }
        if (e === "key")
          this.lean = this.rnd() < 0.5 ? -1 : 1;
      };
      StormView2.prototype.backdrop = function(g, t, ctx) {
        for (var y = 0; y < g.rows - 2; y++) {
          var sy = y - this.top;
          g.fill(0, y, g.cols, 1, sy >= 16 ? SHADE_D : (sy + 1) % 3 === 0 ? SHADE_L : " ", rgb(50, 40, 34), sy >= 16 ? rgb(34, 26, 22) : rgb(28, 24, 24));
        }
        void t;
        void ctx;
      };
      StormView2.prototype.drawScene = function(s, t, ctx) {
        var core = ctx.core, full = this.full(), still = this.still(), succ = this.successAge(), now = ctx.rt.clock.now();
        var nameMode = core.mode !== "password" && core.mode !== "success";
        if (!still && now > this.nextFlash && succ < 0) {
          this.flashAt = now;
          this.boltX = WIN_X + 4 + Math.floor(this.rnd() * (WIN_W - 8));
          this.nextFlash = now + 4e3 + this.rnd() * 7e3;
        }
        var flashAge = (now - this.flashAt) / 1e3;
        var flash = flashAge >= 0 && flashAge < 0.35 ? flashAge < 0.08 ? 1 : 0.6 * (1 - flashAge / 0.35) : 0;
        var ease = succ >= 0 ? Math.max(0.15, 1 - succ / 3) : 1;
        this.setLayer(s, "window");
        var sky = mix(SKY, rgb(200, 210, 240), flash), hill = mix(HILL, rgb(60, 70, 90), flash);
        s.fill(WIN_X, WIN_Y, WIN_W, WIN_H, " ", 7, sky);
        for (var x2 = WIN_X; x2 < WIN_X + WIN_W; x2++) {
          var h = 10 + Math.round(Math.sin(x2 * 0.11) * 1.5 + Math.sin(x2 * 0.31 + 1) * 1.2);
          for (var y = WIN_Y + h; y < WIN_Y + WIN_H; y++)
            s.put(x2, y, y === WIN_Y + h ? UPPER : FULL, hill, sky);
        }
        for (var i = 0; i < this.lights.length; i++) {
          var l = this.lights[i];
          if (!full || Math.floor(t * 2 + l[2] * 10) % 5)
            s.put(l[0], l[1], DOT, rgb(220, 190, 90), null);
        }
        if (flashAge >= 0 && flashAge < 0.14) {
          var bx = this.boltX;
          for (var y = WIN_Y; y < WIN_Y + 9; y++) {
            s.put(bx, y, y % 2 ? "\\" : "/", rgb(255, 255, 255), sky);
            bx += Math.floor(Math.sin(y * 3.7 + this.boltX) * 2);
            bx = Math.max(WIN_X + 1, Math.min(WIN_X + WIN_W - 2, bx));
          }
        }
        this.setLayer(s, "rain");
        s.curAmbient = true;
        var drops = still ? 0 : Math.floor((full ? 70 : 35) * ease);
        for (var i = 0; i < drops; i++) {
          var sp = 14 + i % 5 * 4, x2 = WIN_X + 1 + (i * 37 + Math.floor(t * 3)) % (WIN_W - 2), y = WIN_Y + (i * 11 + Math.floor(t * sp)) % WIN_H;
          s.put(x2, y, i % 3 ? "/" : SHADE_L, mix(rgb(80, 100, 140), rgb(200, 215, 240), flash), null);
        }
        s.curAmbient = false;
        this.setLayer(s, "window");
        s.box(WIN_X - 1, WIN_Y - 1, WIN_W + 2, WIN_H + 2, FRAME, FRAME);
        for (var y = WIN_Y; y < WIN_Y + WIN_H; y++)
          s.put(WIN_X + WIN_W / 2 - 1, y, V_DOUBLE, FRAME, FRAME);
        for (var x2 = WIN_X; x2 < WIN_X + WIN_W; x2++)
          s.put(x2, WIN_Y + 7, H_DOUBLE, FRAME, FRAME);
        s.fill(0, WIN_Y + WIN_H + 1, SCENE_W, 1, UPPER, rgb(100, 72, 50), rgb(28, 24, 24));
        this.setLayer(s, "scene");
        var cx = 12, flick = still ? 0 : Math.sin(t * 11) * 0.5 + Math.sin(t * 17);
        var lx = cx + (full ? Math.round(this.lean * 0.6 + flick * 0.4) : 0);
        if (full)
          this.lean *= 0.9;
        s.put(cx, WIN_Y + WIN_H, "\xB3", rgb(240, 230, 200), null);
        s.put(cx, WIN_Y + WIN_H - 1, "\xB3", rgb(240, 230, 200), null);
        s.put(lx, WIN_Y + WIN_H - 2, flick > 0.6 ? "^" : "*", rgb(255, 220, 90), null);
        for (var x2 = cx - 6; x2 <= cx + 6; x2++)
          s.put(x2, WIN_Y + WIN_H + 1, UPPER, mix(rgb(100, 72, 50), rgb(230, 170, 80), Math.max(0, 1 - Math.abs(x2 - cx) / 7) * 0.5), rgb(28, 24, 24));
        var page = rgb(228, 216, 190), ink = rgb(50, 40, 40), desk = rgb(60, 42, 30);
        s.fill(20, 17, 44, 6, FULL, desk);
        s.fill(22, 18, 40, 4, " ", 7, page);
        s.put(42, 18, LOWER, mix(page, desk, 0.4), page);
        s.put(42, 19, "\xB3", mix(page, desk, 0.4), page);
        s.put(42, 20, "\xB3", mix(page, desk, 0.4), page);
        s.put(42, 21, "\xB3", mix(page, desk, 0.4), page);
        s.text(23, 18, succ >= 0 ? "come in out of the rain," : "guest book", succ >= 0 ? rgb(40, 110, 60) : ink, page);
        s.text(23, 19, "name", mix(ink, page, 0.5), page);
        s.text(28, 19, nameMode ? core.field.substr(0, 13) : core.userName().substr(0, 13), ink, page);
        if (nameMode)
          this.cursorAt(28 + Math.min(13, core.field.length), 19);
        s.text(23, 20, core.mode === "password" ? "word" : "", mix(ink, page, 0.5), page);
        if (core.mode === "password") {
          s.text(28, 20, mask(Math.min(13, core.field.length)), rgb(100, 40, 40), page);
          this.cursorAt(28 + Math.min(13, core.field.length), 20);
        }
        if (succ >= 0)
          s.text(44, 19, core.userName().substr(0, 17), rgb(40, 110, 60), page);
        else
          s.text(44, 19, this.boardName().substr(0, 17), mix(ink, page, 0.3), page);
        if (core.msg)
          s.text(44, 20, core.msg.substr(0, 17), core.msgKind === "bad" ? rgb(160, 40, 40) : msgColor(core) === 10 ? rgb(40, 110, 60) : mix(ink, page, 0.2), page);
        if (core.msg && core.msg.length > 17)
          s.text(44, 21, core.msg.substr(17, 17), core.msgKind === "bad" ? rgb(160, 40, 40) : mix(ink, page, 0.2), page);
        void SHADE_M;
      };
      return StormView2;
    })(ComposedView)
  );

  // build/views/newsroom.js
  var PAPER_X = 6;
  var PAPER_Y = 1;
  var PAPER_W = 56;
  var PAPER_H = 16;
  var PAPER = rgb(236, 226, 200);
  var INK2 = rgb(44, 42, 52);
  var FAINT = rgb(120, 112, 100);
  var STEEL = rgb(90, 92, 100);
  var RED2 = rgb(170, 40, 40);
  var CPS = 80;
  var NewsroomView = (
    /** @class */
    (function(_super) {
      __extends(NewsroomView2, _super);
      function NewsroomView2() {
        var _this = _super !== null && _super.apply(this, arguments) || this;
        _this.id = "newsroom";
        _this.name = "Newsroom";
        _this.intro = "teletype";
        _this.ambient = "newsroom";
        _this.weight = 1;
        _this.tiers = ["full", "lite", "static"];
        _this.skin = { fg: 7, bg: 0, title: 15, hiFg: 0, hiBg: 7, barFg: 15 };
        _this.depth = { bands: ["scene", "paper", "machine", "backdrop"], depths: { scene: 0.08, paper: 0.25, machine: 0.5, backdrop: 1 } };
        _this.sounds = {
          key: [{ w: "SQ", f: 2400, ms: 10 }],
          back: [{ w: "SQ", f: 1600, ms: 10 }],
          badpass: [{ w: "SQ", f: 2400, ms: 10 }, { w: "SQ", f: 2400, ms: 10 }, { w: "SQ", f: 2400, ms: 10 }, { w: "SQ", f: 2400, ms: 10 }],
          success: [{ w: "SIN", f: 2637, ms: 300 }]
        };
        _this.preamble = [];
        _this.startedAt = 0;
        _this.lastKey = "";
        _this.keyAt = 0;
        _this.strikes = [];
        return _this;
      }
      NewsroomView2.prototype.onReset = function(ctx) {
        var b = ctx.rt.board, d = new Date(ctx.rt.clock.now());
        var online = b.onlineNames().length, msgs = b.newMessageCount(), doors = b.doorNames();
        this.preamble = [
          "ZCZC " + b.name.toUpperCase().replace(/[^A-Z0-9]/g, "").substr(0, 6) + "001  " + d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(),
          b.name.toUpperCase() + " WIRE SERVICE  " + clock(ctx.rt.clock.now()),
          "",
          "BULLETIN -- " + online + " CALLER" + (online === 1 ? "" : "S") + " ONLINE, " + msgs + " NEW MESSAGE" + (msgs === 1 ? "" : "S"),
          "OPEN TONIGHT: " + (doors.length ? doors.slice(0, 3).join(", ").toUpperCase() : "CHAT, MAIL, GAMES"),
          "",
          "OPERATOR: STATE YOUR NAME AND PRESS ENTER"
        ];
        this.startedAt = ctx.rt.clock.now();
        this.strikes = [];
        this.lastKey = "";
      };
      NewsroomView2.prototype.onEvent = function(e, ctx) {
        var core = ctx.core;
        if (e === "key") {
          this.lastKey = core.field.slice(-1).toUpperCase();
          this.keyAt = ctx.rt.clock.now();
        }
        if (e === "badpass")
          this.strikes.push("XXXXXXXXXXXXXXXX  " + (core.msg || "NOT ACCEPTED").toUpperCase());
        if (e === "found")
          this.strikes = [];
      };
      NewsroomView2.prototype.backdrop = function(g, t, ctx) {
        for (var y = 0; y < g.rows - 2; y++)
          g.fill(0, y, g.cols, 1, (y + this.top) % 2 ? SHADE_L : " ", rgb(40, 44, 50), rgb(26, 28, 34));
        void t;
        void ctx;
      };
      NewsroomView2.prototype.drawScene = function(s, t, ctx) {
        var core = ctx.core, full = this.full(), still = this.still(), succ = this.successAge(), now = ctx.rt.clock.now();
        var nameMode = core.mode !== "password" && core.mode !== "success";
        var budget = still || core.field.length || core.mode !== "name" || core.touched ? 1e6 : Math.floor((now - this.startedAt) / 1e3 * CPS);
        var lines = [];
        var done = true;
        for (var i = 0; i < this.preamble.length; i++) {
          var ln = this.preamble[i];
          if (budget >= ln.length) {
            lines.push({ text: ln, col: INK2 });
            budget -= ln.length + 1;
          } else {
            lines.push({ text: ln.substr(0, Math.max(0, budget)), col: INK2 });
            done = false;
            break;
          }
        }
        var cursor = null;
        if (done) {
          lines.push({ text: "> " + (nameMode ? core.field : core.userName()), col: INK2 });
          if (nameMode)
            cursor = [2 + core.field.length, lines.length - 1];
          for (var i = 0; i < this.strikes.length; i++)
            lines.push({ text: this.strikes[i], col: RED2 });
          if (core.mode === "password" || succ >= 0) {
            lines.push({ text: "OPERATOR: STATE YOUR PASSWORD", col: INK2 });
            lines.push({ text: "> " + (core.mode === "password" ? mask(core.field.length) : "********"), col: INK2 });
            if (core.mode === "password")
              cursor = [2 + core.field.length, lines.length - 1];
          }
          if (succ >= 0) {
            lines.push({ text: "", col: INK2 });
            lines.push({ text: "WELCOME " + core.userName().toUpperCase() + " -- PATCHING YOU THROUGH", col: rgb(30, 110, 50) });
            lines.push({ text: "NNNN", col: INK2 });
          } else if (core.msg && core.ev !== "badpass")
            lines.push({ text: core.msg.toUpperCase(), col: core.msgKind === "bad" ? RED2 : FAINT });
        }
        var first = Math.max(0, lines.length - (PAPER_H - 1));
        this.setLayer(s, "paper");
        s.fill(PAPER_X, PAPER_Y, PAPER_W, PAPER_H, " ", 7, PAPER);
        for (var x2 = PAPER_X; x2 < PAPER_X + PAPER_W; x2++) {
          s.put(x2, PAPER_Y - 1, x2 % 2 ? LOWER : " ", PAPER, null);
          s.put(x2, PAPER_Y + PAPER_H, UPPER, PAPER, null);
        }
        for (var y = PAPER_Y; y < PAPER_Y + PAPER_H; y += 2) {
          s.put(PAPER_X, y, "o", FAINT, PAPER);
          s.put(PAPER_X + PAPER_W - 1, y, "o", FAINT, PAPER);
        }
        for (var i = first; i < lines.length; i++) {
          var ln = lines[i], y = PAPER_Y + 1 + i - first;
          s.text(PAPER_X + 3, y, ln.text.substr(0, PAPER_W - 6), ln.col, PAPER);
          if (i === lines.length - 1 && !cursor)
            s.put(PAPER_X + 3 + Math.min(PAPER_W - 6, ln.text.length), y, !full || Math.floor(t * 5) % 2 ? FULL : " ", FAINT, PAPER);
        }
        if (cursor)
          this.cursorAt(PAPER_X + 3 + Math.min(PAPER_W - 7, cursor[0]), PAPER_Y + 1 + cursor[1] - first);
        this.setLayer(s, "machine");
        s.fill(PAPER_X + PAPER_W + 2, PAPER_Y, 14, PAPER_H + 1, " ", 7, STEEL);
        s.box(PAPER_X + PAPER_W + 2, PAPER_Y, 14, PAPER_H + 1, rgb(140, 142, 150), STEEL);
        var spin = still ? 0 : Math.floor(t * (done ? 2 : 8)) % 4;
        var reel = function(x3, y2) {
          s.text(x3, y2, "/---\\", rgb(200, 200, 210), STEEL);
          s.text(x3, y2 + 1, "| " + "|/-\\".charAt(spin) + " |", rgb(200, 200, 210), STEEL);
          s.text(x3, y2 + 2, "\\---/", rgb(200, 200, 210), STEEL);
        };
        reel(PAPER_X + PAPER_W + 4, PAPER_Y + 1);
        reel(PAPER_X + PAPER_W + 4, PAPER_Y + 5);
        var lamp = function(y2, label, on, col) {
          s.put(PAPER_X + PAPER_W + 4, y2, on ? SQUARE : BULLET, on ? col : rgb(60, 60, 66), STEEL);
          s.text(PAPER_X + PAPER_W + 6, y2, label, rgb(200, 200, 210), STEEL);
        };
        lamp(PAPER_Y + 10, "LINE", true, rgb(110, 240, 120));
        lamp(PAPER_Y + 11, "MOTOR", !done || core.evAge() < 0.3 || succ >= 0, rgb(255, 190, 60));
        lamp(PAPER_Y + 12, "BELL", succ >= 0 ? Math.floor(t * 4) % 2 === 0 : core.ev === "badpass" && core.evAge() < 1, rgb(255, 80, 60));
        s.text(PAPER_X + PAPER_W + 4, PAPER_Y + 14, this.boardName().substr(0, 10), rgb(230, 230, 240), STEEL);
        s.text(PAPER_X + PAPER_W + 4, PAPER_Y + 15, "MODEL " + (ctx.rt.board.nodeNum || 1) + "5", rgb(150, 152, 160), STEEL);
        this.setLayer(s, "scene");
        s.fill(0, 18, SCENE_W, 5, FULL, rgb(44, 46, 54));
        var rows = ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];
        for (var r = 0; r < rows.length; r++) {
          var row = rows[r], y = 19 + r, x0 = 12 + r * 2;
          for (var k = 0; k < row.length; k++) {
            var ch = row.charAt(k), hot = ch === this.lastKey && now - this.keyAt < 180;
            s.text(x0 + k * 5, y, hot ? "[" + ch + "]" : " " + ch + " ", hot ? rgb(20, 20, 24) : rgb(230, 230, 240), hot ? rgb(255, 230, 150) : rgb(70, 72, 84));
          }
        }
        s.text(14, 22, "                SPACE                ", rgb(230, 230, 240), rgb(70, 72, 84));
        s.text(60, 19, "ENTER", rgb(230, 230, 240), rgb(70, 72, 84));
        void SHADE_M;
        void mix;
      };
      return NewsroomView2;
    })(ComposedView)
  );

  // build/views/all.js
  function createViews() {
    return [
      new ClassicView(),
      new ColdStartView(),
      new DoormanView(),
      new DeparturesView(),
      new VaultView(),
      new TunerView(),
      new ArcadeView(),
      new StackView(),
      new OrbitView(),
      new PondView(),
      new NeonView(),
      new LighthouseView(),
      new SwitchboardView(),
      new MarqueeView(),
      new PlatformView(),
      new DarkroomView(),
      new CampfireView(),
      new StormView(),
      new NewsroomView()
    ];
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
    var rt = createSbbsRuntime({ host: cfg.host, webUrl: cfg.webUrl, debug: cfg.debug, soundDir: cfg.soundDir ? cfg.soundDir.replace(/([^\/])$/, "$1/") : MODULE_DIR + "sounds/" });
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
