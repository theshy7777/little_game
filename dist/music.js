(() => {
  'use strict';

  const tracks = {
    intro: {file:'intro.mp3', volume:.27, loop:true},
    chase: {file:'fog.mp3', volume:.31, loop:true},
    win: {file:'outro.mp3', volume:.27, loop:false}
  };

  window.createOfficeMusic = player => {
    // The same player handles every track so playback starts from the first tap.
    const positions = new Map();
    let current = null;
    let requested = false;
    let chaseTail = 0;

    function reset() {
      player.pause();
      player.removeAttribute('src');
      player.load();
      positions.clear();
      current = null;
      requested = false;
      chaseTail = 0;
    }

    function update(mode, chased, enabled, dt = 0) {
      if (mode === 'playing') chaseTail = chased ? .85 : Math.max(0, chaseTail - dt);
      if (!enabled || document.hidden || (mode !== 'playing' && mode !== 'win')) {
        if (requested) player.pause();
        requested = false;
        return;
      }

      const next = mode === 'win' ? 'win' : chaseTail > 0 ? 'chase' : 'intro';
      if (next !== current) {
        if (current !== null && Number.isFinite(player.currentTime)) {
          positions.set(current, player.currentTime);
        }
        const track = tracks[next];
        current = next;
        requested = false;
        player.loop = track.loop;
        player.volume = track.volume;
        player.src = '../local-music/' + track.file;
        const position = positions.get(next);
        if (position) player.currentTime = position;
      }

      if (!requested && !player.ended) {
        requested = true;
        // Missing local files and blocked autoplay must leave the game playable.
        player.play().catch(() => {});
      }
    }

    return {reset, update};
  };
})();
