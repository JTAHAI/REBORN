
/* 99½ REBORN / Build 003 — an original fictional four-chapter opening.
   Pure simulation-facing narrative code: no DOM, network, wall clock or hidden unlocks.
   Existing standalone activities remain independent of campaign progress. */
(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RebornStory = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
  'use strict';
  const MOTTO = 'Legends Never Die — they EVOLVE.';
  const CHAPTERS = Object.freeze([
    Object.freeze({id:'ignition', number:'01', title:'A second ignition.', mode:'free',
      echo:'A legend is not something you leave behind.',
      brief:'The workshop is quiet. The keys are where you left them. Outside, Blackwater is waiting. This is not a museum piece. This is your way back to the road.',
      objective:'Drive north from Motorworks to the first light on Mill Street. Reach the gold marker under your own power.',
      cue:'Same black paint. Same silver mirrors. One more turn of the key.',
      success:'The first light turns green. Behind you, the workshop disappears into the rain. Ahead of you: everything that comes next.',
      destination:Object.freeze({x:100,z:240,name:'FIRST LIGHT'})}),
    Object.freeze({id:'road', number:'02', title:'The road remembers.', mode:'run',
      echo:'Legends Never Die.',
      brief:'An old route. A new night. The harbor run takes you through the mills and back along the water. Nobody needs a photograph to remember the silhouette. Let them see it move.',
      objective:'Clear all nine Harbor Run gates in 150 seconds. Recovery costs five seconds. Speed matters; bringing the car home matters more.',
      cue:'Nine lights between here and home. Show the road what it remembers.',
      success:'The last gate falls behind you. The car is not living in a memory anymore. It is making a new one.'}),
    Object.freeze({id:'ghost', number:'03', title:'More than a memory.', mode:'pursuit',
      echo:'The past can follow. It cannot choose your next turn.',
      brief:'Three patrol units have your silhouette. Every wide road is an invitation to be seen. The mill blocks still have their alleys. Find a line that belongs to you.',
      objective:'Break every patrol unit’s line of sight for ten seconds. Buildings can conceal you. Open roads can expose you again.',
      cue:'Three sets of lights. One way home: the turn they do not expect.',
      success:'The radio goes quiet. For a moment, all you hear is the engine. They were chasing what the car used to be.'}),
    Object.freeze({id:'evolve', number:'04', title:'They EVOLVE.', mode:'arena',
      echo:MOTTO,
      brief:'The old breaker yard was built for things that had reached the end of their road. Three raiders think you belong here. The systems beneath the bodywork have a different idea.',
      objective:'Cycle Street → Rally → Reborn. Disable three raiders with the pulse or armored impacts. Energy and repair pickups keep you in the fight.',
      cue:'This yard is where stories used to end. Not this one. Bring Reborn online.',
      success:'Silence settles over the yard. The black Mk IV rolls out under its own power. Not replaced. Not forgotten. Evolved.'})
  ]);
  const number = n => Number.isFinite(n) && n > 0 && n < 7200 ? n : null;
  function validateProgress(raw) {
    const result = {version:1, completed:[], best:{}};
    if (!raw || typeof raw !== 'object' || raw.version !== 1) return result;
    const done = new Set(Array.isArray(raw.completed) ? raw.completed.slice(0,32).filter(x=>typeof x==='string') : []);
    // Only contiguous, known chapters unlock the next chapter. Unknown keys are never copied.
    for (const c of CHAPTERS) { if (!done.has(c.id)) break; result.completed.push(c.id); }
    for (const id of result.completed) { const t=number(raw.best?.[id]); if(t!==null)result.best[id]=t; }
    return result;
  }
  function canPlay(progress, index) {
    return Number.isInteger(index) && index>=0 && index<CHAPTERS.length &&
      CHAPTERS.slice(0,index).every(c=>progress.completed.includes(c.id));
  }
  function nextIndex(progress) { return Math.min(progress.completed.length,CHAPTERS.length-1); }
  class Director {
    constructor(progress) { this.progress=validateProgress(progress); this.active=null; this.queue=[]; this.radio=null; this.transcript=[]; this.revision=0; }
    begin(index, sim) {
      if(!canPlay(this.progress,index)) return false;
      const c=CHAPTERS[index]; sim.reset(c.mode);
      if(index===3) { sim.car.mode='street'; sim.car.modeBlend=0; sim.car.rallyBlend=0; }
      this.active={index,id:c.id,seen:new Set(),distanceAtStart:sim.car.distance||0,finished:false,previousHealth:sim.car.health};
      this.queue=[];this.radio=null;this.transcript=[];this.say('opening','MOTORWORKS',c.cue,6);
      return true;
    }
    stop() { this.active=null; this.queue=[];this.radio=null; }
    say(id,speaker,text,duration=5.5,priority=false) {
      if(!this.active || this.active.seen.has(id))return false;
      this.active.seen.add(id);
      const cue={id,speaker,text,remaining:duration};
      if(priority)this.queue.unshift(cue);else this.queue.push(cue);
      if(this.queue.length>4)this.queue.splice(4);
      return true;
    }
    tick(dt,sim) {
      const a=this.active;
      if(!a || a.finished || !Number.isFinite(dt) || dt<=0)return;
      dt=Math.min(dt,.1);
      if(this.radio) { this.radio.remaining-=dt; if(this.radio.remaining<=0)this.radio=null; }
      if(!this.radio && this.queue.length) {
        this.radio=this.queue.shift();this.transcript.push({id:this.radio.id,speaker:this.radio.speaker,text:this.radio.text});
        if(this.transcript.length>32)this.transcript.shift();
      }
      const traveled=Math.max(0,(sim.car.distance||0)-a.distanceAtStart),chapter=CHAPTERS[a.index];
      if(a.index===0) {
        if(traveled>24)this.say('moving','MOTORWORKS','A legend is not something you leave behind. It is something you take forward.');
        const p=chapter.destination;
        if(traveled>=65 && Math.hypot(sim.car.x-p.x,sim.car.z-p.z)<15 && sim.car.health>0 && sim.mission.status==='active') {
          sim.mission.status='complete';sim.emit('finish',{success:true,time:sim.mission.time});
        }
      }
      if(a.index===2 && sim.escape>3)this.say('losing','MOTORWORKS','There. Hold that silence. You are more than the shape in their mirrors.');
      if(sim.car.health<32 && a.previousHealth>=32)this.say('damage','MOTORWORKS','A rebuild is not a goodbye. Protect what brought you this far.',6,true);
      a.previousHealth=sim.car.health;
    }
    event(e,sim) {
      const a=this.active;if(!a || a.finished || !e)return;
      if(e.type==='transform') {
        if(e.mode==='rally')this.say('rally','99½ / SYSTEMS','Different ground. Same soul. Rally systems online.');
        if(e.mode==='reborn')this.say('reborn','99½ / SYSTEMS',MOTTO+' Reborn systems online.',6.5,true);
      }
      if(a.index===1 && e.type==='checkpoint') {
        if(e.index===3)this.say('gate3','MOTORWORKS','Legends Never Die. Not while there is road left to drive.');
        if(e.index===7)this.say('gate7','MOTORWORKS','Two lights left. Bring the old car into a new morning.');
      }
      if(a.index===3 && e.type==='destroy' && e.kind==='raider') {
        if(sim.kills===1)this.say('raider1','MOTORWORKS','They saw an old car. You knew what it could become.');
        if(sim.kills===2)this.say('raider2','99½ / SYSTEMS','One remains. Finish the evolution.');
      }
    }
    finish(success,sim) {
      const a=this.active;
      if(!a || a.finished)return false;
      // A result alone cannot advance a chapter. It must match a completed live activity.
      if(success && (sim.mode!==CHAPTERS[a.index].mode || sim.mission.status!=='complete' || sim.car.health<=0))return false;
      a.finished=true;this.queue=[];this.radio=null;
      if(!success)return false;
      if(!this.progress.completed.includes(a.id))this.progress.completed.push(a.id);
      const time=number(sim.mission.time),best=this.progress.best[a.id];
      if(time!==null && (!best || time<best))this.progress.best[a.id]=time;
      this.revision++;return true;
    }
    objective(sim) {
      if(!this.active)return null;
      const c=CHAPTERS[this.active.index];
      if(this.active.index!==0)return {chapter:c.number,title:c.title,echo:c.echo};
      const p=c.destination,d=Math.hypot(sim.car.x-p.x,sim.car.z-p.z);
      return {chapter:c.number,title:c.title,echo:c.echo,destination:p,detail:'FIRST LIGHT / '+Math.round(d)+' m — follow Mill Street north.',progress:Math.max(0,Math.min(1,1-d/75))};
    }
    snapshot() {
      const a=this.active;
      return {active:a?{index:a.index,id:a.id,finished:a.finished}:null,completed:[...this.progress.completed],next:nextIndex(this.progress),
        radio:this.radio?{id:this.radio.id,speaker:this.radio.speaker,text:this.radio.text,remaining:this.radio.remaining}:null,
        queued:this.queue.length,transcript:this.transcript.map(x=>({...x})),revision:this.revision};
    }
  }
  return {MOTTO,CHAPTERS,validateProgress,canPlay,nextIndex,Director};
});

