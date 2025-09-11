// canvas-animations.js
// Simple animation manager and a few lightweight animations for use in
// the future-login canvasFrame (Frame-based rendering).
// Each animation implements: init(frame), tick(), dispose()
// Animations should avoid blocking; keep work per tick minimal.

if(typeof(load) === 'function') {
	// assume frame.js already loaded by caller
}

(function(){
"use strict";

// Attempt to load Synchronet's event-timer library for lightweight scheduling.
try { if(typeof Timer === 'undefined') load('event-timer.js'); } catch(e) { /* optional */ }

function rand(a,b){ return a + Math.floor(Math.random()*(b-a+1)); }

// Base helper to write char at x,y (1-based) with optional attr
function put(frame,x,y,ch,attr){
	try {
		if(attr!==undefined) frame.attr=attr;
		frame.gotoxy(x,y); frame.putmsg(ch);
	} catch(e){}
}

// TV Static (CP437 noise)
function TvStatic(){
	this.chars = '\xB0\xB1\xB2\xDB .:;!+*=?%#@';
	this.colors = [WHITE,LIGHTGRAY,LIGHTCYAN,CYAN,LIGHTGREEN,LIGHTMAGENTA,LIGHTBLUE,LIGHTRED,YELLOW];
}
TvStatic.prototype.init = function(frame){ this.f=frame; };
TvStatic.prototype.tick = function(){
	var f=this.f; if(!f) return;
	var w=f.width, h=f.height;
	// Draw a sparse static: random subset per tick for performance
	for(var i=0;i<w*h/4;i++){
		var x=rand(1,w), y=rand(1,h);
		var ch=this.chars.charAt(rand(0,this.chars.length-1));
		f.gotoxy(x,y);
		f.attr=this.colors[rand(0,this.colors.length-1)];
		f.putmsg(ch);
	}
	f.cycle();
};
TvStatic.prototype.dispose = function(){};

// Matrix Rain (simplified)
function MatrixRain(){
	this.columns = [];
	this.glyphs = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ#$%&*@';
}
MatrixRain.prototype.init = function(frame, opts){
	this.f=frame; this.columns=[];
	this.sparse = Math.max(1,(opts && opts.matrix_sparse)||1); // update 1/sparse of columns per tick
	this.phase = 0;
	for(var x=1;x<=frame.width;x++){
		if(Math.random()<0.6) this.columns.push({x:x,y:rand(1,frame.height),speed:rand(1,2)});
	}
};
MatrixRain.prototype.tick = function(){
	var f=this.f; if(!f) return;
	var h=f.height;
	f.attr=GREEN;
	var phaseMod = this.phase % this.sparse;
	for(var i=0;i<this.columns.length;i++){
		if((i % this.sparse)!==phaseMod) continue; // throttle column updates
		var c=this.columns[i];
		c.y += c.speed; if(c.y>h+5){ c.y=0; }
		var trailLen = 5;
		for(var t=0;t<trailLen;t++){
			var yy = c.y - t;
			if(yy>=1 && yy<=h){
				f.gotoxy(c.x,yy);
				var ch=this.glyphs.charAt(rand(0,this.glyphs.length-1));
				if(t===0) f.attr=WHITE; else if(t<3) f.attr=LIGHTGREEN; else f.attr=GREEN;
				f.putmsg(ch);
			}
		}
	}
	this.phase++;
	f.cycle();
};
MatrixRain.prototype.dispose = function(){};

// Game of Life (enhanced): wrap-around edges, half-block compression, color cycle, reseed on stagnation
function Life(){
	this.grid=null; this.next=null; this.w=0; this.h=0; this.tickCount=0; this.lastHash='';
	this.density=0.28; // initial fill
	this.reseedAfter=400; // fallback reseed timer
	this.stagnantFrames=0; this.maxStagnant=60; // reseed if unchanged pattern ~60 frames
	this.palette=[LIGHTGREEN,GREEN,LIGHTCYAN,CYAN,LIGHTMAGENTA,MAGENTA,YELLOW,WHITE];
	this.colorIndex=0;
}
Life.prototype._alloc = function(){
	this.grid=[]; this.next=[];
	for(var y=0;y<this.h;y++){
		var r=[], n=[]; for(var x=0;x<this.w;x++){ r.push(Math.random()<this.density?1:0); n.push(0);} this.grid.push(r); this.next.push(n);
	}
};
Life.prototype.init = function(frame){
	this.f=frame; this.w=frame.width; this.h=frame.height*2; // half-block vertical compression
	this._alloc(); this.tickCount=0; this.lastHash=''; this.stagnantFrames=0; this.colorIndex=0;
};
Life.prototype._step = function(){
	var w=this.w, h=this.h, g=this.grid, ngrid=this.next;
	for(var y=0;y<h;y++){
		var y1=(y+1)%h, y_1=(y-1+h)%h;
		for(var x=0;x<w;x++){
			var x1=(x+1)%w, x_1=(x-1+w)%w;
			var alive=g[y][x];
			var count = g[y_1][x_1]+g[y_1][x]+g[y_1][x1]
					   +g[y][x_1]              +g[y][x1]
					   +g[y1][x_1]+g[y1][x]+g[y1][x1];
			ngrid[y][x] = (alive && (count===2||count===3)) || (!alive && count===3) ? 1:0;
		}
	}
	var tmp=this.grid; this.grid=this.next; this.next=tmp;
};
Life.prototype._hash = function(){
	// lightweight hash: sample every 4th cell
	var g=this.grid, w=this.w, h=this.h, acc=0;
	for(var y=0;y<h;y+=4) for(var x=0;x<w;x+=4) acc = (acc*131 + g[y][x]) & 0x7fffffff;
	return acc.toString(36);
};
Life.prototype._draw = function(){
	var f=this.f; var w=this.w; var visH=Math.floor(this.h/2);
	f.gotoxy(1,1); f.attr=this.palette[this.colorIndex%this.palette.length];
	for(var vy=0; vy<visH; vy++){
		var yTop=vy*2, yBot=yTop+1; var line='';
		for(var x=0;x<w;x++){
			var top=this.grid[yTop][x], bot=this.grid[yBot][x];
			if(top && bot) line+='\xDB';
			else if(top) line+='\xDF';
			else if(bot) line+='\xDC';
			else line+=' ';
		}
		if(line.length>f.width) line=line.substr(0,f.width);
		f.putmsg(line+'\r\n');
	}
	f.cycle();
};
Life.prototype.tick = function(){
	if(!this.f) return;
	this._step();
	this.tickCount++;
	if(this.tickCount % 15 === 0) this.colorIndex++; // slow color cycle
	var h=this._hash();
	if(h===this.lastHash) this.stagnantFrames++; else this.stagnantFrames=0;
	this.lastHash=h;
	if(this.stagnantFrames>this.maxStagnant || this.tickCount>this.reseedAfter){
		this._alloc(); this.tickCount=0; this.stagnantFrames=0; this.colorIndex=0;
	}
	this._draw();
};
Life.prototype.dispose = function(){};


// Animation Manager
function AnimationManager(frame, opts){
	this.frame=frame;
	this.opts=opts||{};
	this.animations={};
	this.order=[];
	this.current=null;
	this.lastSwitch=js.global ? js.global.uptime : time();
	this.interval = this.opts.switch_interval || 30; // seconds
	this.prevName = null;
	this.fps = Math.max(1, this.opts.fps || 8);
	this._ownedFrames=[]; // frames created by animations (child frames) to close on dispose
	// If Timer is available, prefer event-driven scheduling over manual Date.now comparisons.
	this.timer = (typeof Timer === 'function') ? new Timer() : null;
	if(this.timer){
		var self=this;
		// Animation frame event
		this._renderEvent = this.timer.addEvent(Math.floor(1000/this.fps), true, function(){
			// Idle gating
			if(self.opts.idle_only && typeof self.opts.last_key_time === 'number'){
				var idleForSec = time() - self.opts.last_key_time;
				var graceSec = (self.opts.idle_grace_ms||750)/1000;
				if(idleForSec < graceSec) return; // skip this frame silently
			}
			if(!self.current) self.start();
			if(!self.current) return;
			try { self.current.tick(); } catch(e) { try{ log(LOG_ERR,'animation tick error '+(self.prevName||'?')+': '+e);}catch(_){}; throw e; }
		}, [], this);
		// Switch event (only if interval > 0)
		if(this.interval>0){
			this._switchEvent = this.timer.addEvent(this.interval*1000, true, function(){
				self.start();
			}, [], this);
		}
	} else {
		// Fallback manual scheduler fields
		this._nextRenderTime = Date.now();
	}
}
AnimationManager.prototype.add = function(name, ctor){ this.animations[name]=ctor; this.order.push(name); };
AnimationManager.prototype._pickNext = function(){
	if(!this.order.length) return null;
	if(this.opts.sequence && this.opts.sequence.length){
		// maintain pointer
		if(this._seqIndex===undefined) this._seqIndex=0;
		var name = this.opts.sequence[this._seqIndex % this.opts.sequence.length];
		this._seqIndex++;
		return name;
	}
	if(this.order.length===1) return this.order[0];
	var name;
	var attempts=0;
	do {
		name = this.order[rand(0,this.order.length-1)];
		attempts++;
	} while(name===this.prevName && attempts<5);
	return name;
};
AnimationManager.prototype.start = function(name){
	// Dispose previous animation and any owned frames
	if(this.current && this.current.dispose){
		try { this.current.dispose(); } catch(e) {}
	}
	if(this._ownedFrames && this._ownedFrames.length){
		for(var i=0;i<this._ownedFrames.length;i++){
			try { if(this._ownedFrames[i]) this._ownedFrames[i].close(); } catch(e) {}
		}
		this._ownedFrames.length=0;
	}
	if(!name) name=this._pickNext();
	if(!name) return;
	var ctor=this.animations[name];
	if(!ctor) return;
	this.current = new ctor();
	// Provide a shallow wrapper opts with ownFrame registration hook
	var passOpts={};
	for(var k in this.opts) if(Object.prototype.hasOwnProperty.call(this.opts,k)) passOpts[k]=this.opts[k];
	var self=this;
	passOpts.ownFrame=function(fr){ if(fr) self._ownedFrames.push(fr); };
	try { this.current.init(this.frame, passOpts); } catch(initErr){ try { log(LOG_ERR,'animation init error '+name+': '+initErr); }catch(_){}; throw initErr; }
	if(this.opts.clear_on_switch){ try{ this.frame.clear(); }catch(e){} }
	if(this.opts.debug){ try{ log(LOG_DEBUG,'anim switch -> '+name); }catch(e){} }
	this.prevName = name;
	this.lastSwitch=time();
};
AnimationManager.prototype.tick = function(){
	if(!this.frame) return;
	if(this.timer){
		// Drive the event timer; events handle rendering & switching.
		this.timer.cycle();
	} else {
		// Fallback legacy loop (if event-timer not available)
		if(!this.current) this.start();
		if(!this.current) return;
		if(this.opts.idle_only && typeof this.opts.last_key_time === 'number'){
			var idleForSec = time() - this.opts.last_key_time;
			var graceSec = (this.opts.idle_grace_ms||750)/1000;
			if(idleForSec < graceSec) return;
		}
		var now = Date.now();
		if(now < this._nextRenderTime) return;
		this._nextRenderTime = now + Math.floor(1000/this.fps);
		if(this.interval>0 && (time()-this.lastSwitch)>=this.interval){
			this.start();
		}
		try { this.current.tick(); } catch(e) { try{ log(LOG_ERR,'animation tick error '+(this.prevName||'?')+': '+e);}catch(_){}; throw e; }
	}
};
AnimationManager.prototype.dispose = function(){
	// Stop timer events
	try {
		if(this.timer){
			// Best-effort removal of events
			if(this._renderEvent && typeof this.timer.removeEvent === 'function') try{ this.timer.removeEvent(this._renderEvent); }catch(e){}
			if(this._switchEvent && typeof this.timer.removeEvent === 'function') try{ this.timer.removeEvent(this._switchEvent); }catch(e){}
			if(typeof this.timer.clearEvents === 'function') try{ this.timer.clearEvents(); }catch(e){}
			if(typeof this.timer.killEvents === 'function') try{ this.timer.killEvents(); }catch(e){}
			if(typeof this.timer.dispose === 'function') try{ this.timer.dispose(); }catch(e){}
		}
	} catch(e){}
	// Dispose current animation
	try { if(this.current && this.current.dispose) this.current.dispose(); } catch(e){}
	this.current=null;
	// Close any remaining owned frames
	if(this._ownedFrames){
		for(var i=0;i<this._ownedFrames.length;i++){
			try { if(this._ownedFrames[i]) this._ownedFrames[i].close(); } catch(e){}
		}
		this._ownedFrames.length=0;
	}
};

// Return module object instead of mutating global namespace
return {
	AnimationManager: AnimationManager,
	TvStatic: TvStatic,
	MatrixRain: MatrixRain,
	Life: Life
};

})();
