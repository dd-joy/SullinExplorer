(() => {
  const form = document.getElementById('search-form');
  const search = document.getElementById('search-query');
  const player = document.createElement('section');
  player.className = 'music-window'; player.hidden = true;
  player.setAttribute('role','dialog'); player.setAttribute('aria-label','Sullin Media Player');
  player.innerHTML = `
    <div class="music-titlebar"><span>♫ Sullin Media Player</span><div><button type="button" data-action="minimize" aria-label="Minimize">─</button><button type="button" data-action="maximize" aria-label="Resize">□</button><button type="button" data-action="close" aria-label="Close">×</button></div></div>
    <div class="music-inner">
      <div class="music-menubar">SullinExplorer <span>Music Library</span></div>
      <div class="music-tabs"><strong>Now Playing</strong><span>Music</span><span>Library</span></div>
      <div class="music-content">
        <div class="music-stage"><div class="music-now"><small>Sullin Media Player</small><h2 id="music-track-title">Music</h2></div>
          <div class="music-album"><div class="music-cd" aria-hidden="true"></div><div><span class="music-album-label">MUSIC COLLECTION</span><p id="music-album-title">SullinExplorer</p><p id="music-artist"></p><p id="music-album-name"></p><p id="music-track-meta"></p><span class="music-stars" aria-hidden="true">★★★★★</span></div></div>
          <div class="music-visualizer" aria-hidden="true">${Array.from({length:26},(_,i)=>`<i style="--bar-height:${25+(i*37)%76}%;--bar-delay:-${i*.13}s"></i>`).join('')}</div>
        </div>
        <aside class="music-playlist"><div class="music-list-heading"><span id="music-list-label">Playlist</span><button type="button" data-action="refresh" aria-label="Refresh playlist">↻</button></div><ol id="music-tracks"></ol></aside>
      </div>
      <div class="music-seek"><input id="music-position" type="range" min="0" max="1000" value="0" aria-label="Seek" disabled><span id="music-time">0:00 / 0:00</span></div>
      <div class="music-controls"><button type="button" data-action="previous" aria-label="Previous">⏮</button><button class="music-play" type="button" data-action="play" aria-label="Play">▶</button><button type="button" data-action="stop" aria-label="Stop">■</button><button type="button" data-action="next" aria-label="Next">⏭</button><button type="button" data-action="shuffle" aria-label="Shuffle" aria-pressed="false">⇄</button><button type="button" data-action="repeat" aria-label="Repeat" aria-pressed="false">↻</button><label class="music-volume">♪ <input id="music-volume" type="range" min="0" max="1" step="0.01" value="0.7" aria-label="Volume"></label></div>
      <p id="music-status" role="status"></p>
    </div>`;
  document.body.append(player);
  const restoreButton = document.createElement('div');
  restoreButton.className='music-restore';restoreButton.hidden=true;
  const restoreOpen=document.createElement('button');restoreOpen.type='button';restoreOpen.className='music-restore-open';
  const restoreClose=document.createElement('button');restoreClose.type='button';restoreClose.className='music-restore-close';restoreClose.textContent='×';
  restoreButton.append(restoreOpen,restoreClose);
  const mobileScreen=window.matchMedia('(max-width:740px)');
  function placeRestoreButton() {
    if(mobileScreen.matches)document.body.append(restoreButton);
    else document.querySelector('.browser-tabs').insertBefore(restoreButton,document.querySelector('.browser-new-tab'));
  }
  mobileScreen.addEventListener('change',placeRestoreButton);
  placeRestoreButton();
  for (const edge of ['n','s','e','w','ne','nw','se','sw']) {
    const handle = document.createElement('div');
    handle.className = `music-resize music-resize-${edge}`;
    handle.dataset.edge = edge;
    handle.setAttribute('aria-hidden','true');
    player.append(handle);
  }
  const audio = new Audio(); audio.preload = 'metadata'; audio.volume = .7;
  const bars = [...player.querySelectorAll('.music-visualizer i')];
  let audioContext, analyser, spectrum, visualFrame = 0;
  function resetVisualizer() {
    cancelAnimationFrame(visualFrame); visualFrame = 0;
    bars.forEach(bar => { bar.style.transform = 'scaleY(.025)'; });
  }
  async function prepareVisualizer() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    if (!audioContext) {
      audioContext = new AudioContext();
      analyser = audioContext.createAnalyser();
      analyser.fftSize = 2048; analyser.smoothingTimeConstant = .8;
      analyser.minDecibels = -85; analyser.maxDecibels = -20;
      audioContext.createMediaElementSource(audio).connect(analyser);
      analyser.connect(audioContext.destination);
      spectrum = new Uint8Array(analyser.frequencyBinCount);
    }
    if (audioContext.state === 'suspended') await audioContext.resume();
  }
  function animateVisualizer() {
    if (visualFrame || !analyser || audio.paused || player.hidden) return;
    function draw() {
      if (audio.paused || audio.ended || player.hidden) { resetVisualizer(); return; }
      analyser.getByteFrequencyData(spectrum);
      const binHz = audioContext.sampleRate / analyser.fftSize;
      const highHz = Math.min(16000,audioContext.sampleRate / 2);
      bars.forEach((bar,i) => {
        const low = Math.max(1,Math.floor(40 * (highHz / 40) ** (i / bars.length) / binHz));
        const high = Math.min(spectrum.length,Math.max(low + 1,Math.ceil(40 * (highHz / 40) ** ((i+1) / bars.length) / binHz)));
        let energy = 0;
        for (let bin=low;bin<high;bin++) energy += (spectrum[bin] / 255) ** 2;
        bar.style.transform = `scaleY(${Math.max(.025,Math.sqrt(energy / (high-low)))})`;
      });
      visualFrame = requestAnimationFrame(draw);
    }
    visualFrame = requestAnimationFrame(draw);
  }
  const $ = selector => player.querySelector(selector);
  const list = $('#music-tracks'), seek = $('#music-position'), status = $('#music-status');
  let tracks = [], index = -1, repeat = false, shuffle = false, loading = false, opened = false;
  let previousSearch = search.value || 'Sullin', drag = null, wasFocus;
  const copy = {
    ko: { playlist:'재생 목록', empty:'Music 폴더에 음악을 넣어주세요. MP3 권장 · 추가 후 ↻로 목록 갱신', loading:'음악 목록을 불러오는 중…', ready:'곡을 선택하거나 ▶를 눌러 재생하세요.', error:'재생하지 못했어요. 파일과 브라우저 지원 형식을 확인해 주세요.', loadError:'목록을 불러오지 못했어요. 로컬은 npm start로 실행해 주세요.', count:n=>`${n}곡`, play:'재생',pause:'일시정지' },
    en: { playlist:'Playlist', empty:'Add audio files to Music, then click ↻. MP3 recommended.', loading:'Loading music…', ready:'Select a track or press ▶ to play.', error:'Playback failed. Check the file and browser codec support.', loadError:'Unable to load music. For local use, run npm start.', count:n=>`${n} tracks`,play:'Play',pause:'Pause' },
    th: { playlist:'รายการเพลง', empty:'เพิ่มเพลงในโฟลเดอร์ Music แล้วกด ↻ แนะนำ MP3', loading:'กำลังโหลดเพลง…', ready:'เลือกเพลงหรือกด ▶ เพื่อเล่น', error:'เล่นไม่ได้ โปรดตรวจสอบไฟล์และรูปแบบที่เบราว์เซอร์รองรับ', loadError:'โหลดรายการเพลงไม่ได้ สำหรับใช้งานในเครื่องให้รัน npm start', count:n=>`${n} เพลง`,play:'เล่น',pause:'หยุดชั่วคราว' },
  };
  const text = () => copy[document.documentElement.lang] || copy.en;
  const time = seconds => Number.isFinite(seconds) ? `${Math.floor(seconds/60)}:${String(Math.floor(seconds%60)).padStart(2,'0')}` : '0:00';
  function playingState() {
    updateRestoreButton();
    if (audio.paused || audio.ended) resetVisualizer(); else animateVisualizer();
    player.classList.toggle('music-playing', !audio.paused);
    $('[data-action="play"]').textContent = audio.paused ? '▶' : 'Ⅱ';
    $('[data-action="play"]').setAttribute('aria-label', audio.paused ? text().play : text().pause);
  }
  function renderList() {
    $('#music-list-label').textContent = text().playlist;
    list.replaceChildren();
    tracks.forEach((track,i) => {
      const item = document.createElement('li'), button = document.createElement('button');
      button.type = 'button'; button.textContent = `${String(i+1).padStart(2,'0')}  ${track.title}`;
      button.classList.toggle('selected', i === index);
      if (i === index) button.setAttribute('aria-current','true');
      button.addEventListener('click',()=>select(i,true)); item.append(button); list.append(item);
    });
    for (const action of ['play','previous','next','stop','shuffle','repeat']) $(`[data-action="${action}"]`).disabled = !tracks.length;
  }
  async function play() {
    if (!tracks.length) return;
    if (index < 0) { select(0,false); }
    try {
      // Create/resume the audio graph from the user's playback action.
      try { await prepareVisualizer(); } catch { /* Playback remains available without visualization. */ }
      await audio.play(); status.textContent = tracks[index].title;
    }
    catch { status.textContent = text().error; }
    playingState();
  }
  function select(next, start) {
    if (!tracks[next]) return;
    index = next; audio.src = tracks[index].src;
    updateRestoreButton();
    setAlbumBackground(tracks[index]);
    $('#music-track-title').textContent = tracks[index].title;
    renderTitle(tracks[index]);
    $('#music-artist').textContent = tracks[index].artist || '';
    $('#music-album-name').textContent = tracks[index].album || '';
    $('#music-track-meta').textContent = [tracks[index].year?.match(/\d{4}/)?.[0], tracks[index].track ? `Track ${tracks[index].track}` : '', tracks[index].genre].filter(Boolean).join(' · ');
    seek.value = 0; seek.disabled = true;
    renderList(); playingState(); if (start) play();
  }
  function renderTitle(track) {
    const title=$('#music-album-title');
    title.textContent=track.title;
    title.classList.remove('has-typography');
    if(typeof track.titleImage!=='string'||!track.titleImage.startsWith('Music/'))return;
    try {
      const url=new URL(track.titleImage,document.baseURI);
      if(url.origin!==location.origin)return;
      const image=document.createElement('img');
      image.alt=track.title;image.src=url.href;image.draggable=false;
      image.addEventListener('error',()=>{if(title.contains(image)){title.textContent=track.title;title.classList.remove('has-typography');}},{once:true});
      title.replaceChildren(image);title.classList.add('has-typography');
    } catch { /* Keep the text title if the asset URL is invalid. */ }
  }
  function setAlbumBackground(track) {
    const stage=$('.music-stage');
    stage.style.removeProperty('--album-background');
    if (typeof track?.cover !== 'string' || !track.cover.startsWith('Music/')) return;
    try {
      const url=new URL(track.cover,document.baseURI);
      if(url.origin!==location.origin)return;
      stage.style.setProperty('--album-background',`url(${JSON.stringify(url.href)})`);
    } catch { /* Keep the default background if no valid cover is available. */ }
  }
  function advance(direction, start = true) {
    if (!tracks.length) return;
    let next = (index + direction + tracks.length) % tracks.length;
    if (shuffle && tracks.length > 1) { do { next = Math.floor(Math.random()*tracks.length); } while(next === index); }
    select(next,start);
  }
  let libraryRequest = null;
  function load(silent = false) {
    if (libraryRequest) return libraryRequest;
    libraryRequest = readLibrary(silent).finally(()=>{libraryRequest=null;});
    return libraryRequest;
  }
  async function readLibrary(silent) {
    loading = true; if (!silent) status.textContent = text().loading;
    $('[data-action="refresh"]').disabled = true;
    try {
      const response = await fetch(window.sullinDeployment?.static ? 'Music/tracks.json' : '/api/music', { cache:'no-store', signal:AbortSignal.timeout(15000) });
      if (!response.ok) throw new Error('music');
      const data = await response.json();
      if (!Array.isArray(data)) throw new Error('music');
      const current = tracks[index]?.src;
      tracks = data.filter(track => {
        if (typeof track.title !== 'string' || typeof track.src !== 'string' || !track.src.startsWith('Music/')) return false;
        try { const url = new URL(track.src,document.baseURI); return url.origin === location.origin && !decodeURIComponent(track.src).split('/').includes('..'); } catch { return false; }
      });
      index = tracks.findIndex(track=>track.src===current);
      if(index>=0)renderTitle(tracks[index]);
      setAlbumBackground(tracks[index]);
      if (current && index < 0) { audio.pause(); audio.removeAttribute('src'); audio.load(); }
      renderList();
      status.textContent = tracks.length ? `${text().count(tracks.length)} · ${text().ready}` : text().empty;
      if (index < 0) { $('#music-track-title').textContent = 'Music'; renderTitle({title:'SullinExplorer'}); for(const id of ['#music-artist','#music-album-name','#music-track-meta'])$(id).textContent=''; }
    } catch { if (!silent) status.textContent = text().loadError; }
    finally { loading = false; $('[data-action="refresh"]').disabled = false; }
  }
  function updateRestoreButton() {
    const lang=document.documentElement.lang;
    const label=lang==='ko'?'음악 플레이어 열기':lang==='th'?'เปิดเครื่องเล่นเพลง':'Open music player';
    const title=tracks[index]?.title || 'Sullin Media Player';
    restoreOpen.textContent=`Now Playing ♪ ${title}`;
    restoreOpen.title=`${label} · ${title}`;restoreOpen.setAttribute('aria-label',`${label} · ${title}`);
    restoreClose.setAttribute('aria-label',lang==='ko'?'음악 플레이어 닫기':lang==='th'?'ปิดเครื่องเล่นเพลง':'Close music player');
    $('[data-action="minimize"]').setAttribute('aria-label',lang==='ko'?'최소화':lang==='th'?'ย่อหน้าต่าง':'Minimize');
  }
  new MutationObserver(updateRestoreButton).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  restoreOpen.addEventListener('click',()=>{
    player.hidden=false;opened=true;restoreButton.hidden=true;
    playingState();$('[data-action="minimize"]').focus();
  });
  restoreClose.addEventListener('click',close);
  function close() { audio.pause(); player.hidden = true; opened = false; restoreButton.hidden=true; resetVisualizer(); if (wasFocus?.isConnected) wasFocus.focus(); }
  player.addEventListener('click',event => {
    const button = event.target.closest('[data-action]'); if (!button || button.disabled) return;
    switch(button.dataset.action) {
      case 'minimize': player.hidden=true;opened=false;restoreButton.hidden=false;resetVisualizer();updateRestoreButton();restoreOpen.focus();break;
      case 'close': close(); break;
      case 'maximize': player.classList.toggle('music-expanded'); player.style.left='';player.style.top='';player.style.transform='';player.style.width='';player.style.height=''; break;
      case 'refresh': load(); break;
      case 'play': if(audio.paused) play(); else audio.pause(); break;
      case 'stop': audio.pause(); audio.currentTime=0; break;
      case 'previous': if(audio.currentTime>3) audio.currentTime=0; else advance(-1); break;
      case 'next': advance(1); break;
      case 'shuffle': shuffle=!shuffle;button.setAttribute('aria-pressed',String(shuffle));break;
      case 'repeat': repeat=!repeat;button.setAttribute('aria-pressed',String(repeat));break;
    }
  });
  audio.addEventListener('play',playingState); audio.addEventListener('pause',playingState);
  audio.addEventListener('error',()=>{status.textContent=text().error;playingState();});
  audio.addEventListener('loadedmetadata',()=>{seek.disabled=!Number.isFinite(audio.duration);});
  audio.addEventListener('timeupdate',()=>{seek.value=audio.duration?audio.currentTime/audio.duration*1000:0;$('#music-time').textContent=`${time(audio.currentTime)} / ${time(audio.duration)}`;});
  audio.addEventListener('ended',()=>{if(repeat){audio.currentTime=0;play();}else if(shuffle||index<tracks.length-1)advance(1);else playingState();});
  seek.addEventListener('input',()=>{if(Number.isFinite(audio.duration))audio.currentTime=Number(seek.value)/1000*audio.duration;});
  $('#music-volume').addEventListener('input',event=>{audio.volume=Number(event.target.value);});
  const normalizeTitle = value => value.normalize('NFC').replace(/\s+/gu,'').toLowerCase();
  const songAliases = {
    andless: ['앤드리스', 'dosemfltm'],
    dna: ['디엔에이', 'eldpsdpdl', 'Dream N Access', '드림 엔 액세스'],
    'dna(dreamnaccess)': ['DNA', '디엔에이', 'eldpsdpdl', 'Dream N Access', '드림 엔 액세스'],
    dreamdress: ['드림 드레스', 'emfla emfptm'],
    iwantyoutoknow: ['아이 원트 유 투 노우', 'dkdl dnjsxm db xn shdn'],
    '내적댄스(innerdance)': ['내적 댄스', 'Inner Dance', 'sowjr eostm'],
    '내적댄스': ['Inner Dance', 'sowjr eostm'],
    innerdance: ['내적 댄스', 'sowjr eostm'],
    justdoit: ['저스트 두 잇', 'wjtmxm en dlt'],
    seeyou: ['씨 유', 'Tl db'],
    welcometoheaven: ['웰컴 투 해븐', '웰컴 투 헤븐', 'dnpfzja xn goqms', 'dnpfzja xn gpqms'],
  };
  function openPlayer() {
    search.value=previousSearch||'Sullin';
    wasFocus=document.activeElement;player.hidden=false;opened=true;restoreButton.hidden=true;playingState();$('[data-action="close"]').focus();
  }
  let resumeSearch = false, searchRequest = 0;
  form.addEventListener('submit',event=>{
    if(resumeSearch){previousSearch=search.value;return;}
    const query=search.value, key=normalizeTitle(query), request=++searchRequest;
    event.preventDefault();event.stopImmediatePropagation();
    if(key==='music'){openPlayer();load();return;}
    const match=()=>tracks.findIndex(track=>[track.title,track.filename].some(title=>{
      if(typeof title!=='string')return false;
      const normalized=normalizeTitle(title);
      return normalized===key || (songAliases[normalized] || []).some(alias=>normalizeTitle(alias)===key);
    }));
    const cached=key ? match() : -1;
    if(cached>=0){openPlayer();select(cached,true);return;}
    // Refresh before falling back, including files added while the page is open.
    load(true).then(()=>{
      if(request!==searchRequest||search.value!==query)return;
      const found=key ? match() : -1;
      if(found>=0){openPlayer();select(found,true);return;}
      resumeSearch=true;
      try { form.requestSubmit(); } finally { resumeSearch=false; }
    });
  },{capture:true});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&opened)close();});
  const titlebar=$('.music-titlebar');
  titlebar.addEventListener('pointerdown',event=>{
    if(event.button!==0||event.target.closest('button')||player.classList.contains('music-expanded'))return;
    const rect=player.getBoundingClientRect();drag={id:event.pointerId,x:event.clientX,y:event.clientY,left:rect.left,top:rect.top};
    player.style.transform='none';player.style.left=`${rect.left}px`;player.style.top=`${rect.top}px`;titlebar.setPointerCapture(event.pointerId);
  });
  titlebar.addEventListener('pointermove',event=>{
    if(!drag||drag.id!==event.pointerId)return;
    player.style.left=`${Math.max(0,Math.min(innerWidth-player.offsetWidth,drag.left+event.clientX-drag.x))}px`;
    player.style.top=`${Math.max(0,Math.min(innerHeight-40,drag.top+event.clientY-drag.y))}px`;
  });
  for(const name of ['pointerup','pointercancel','lostpointercapture'])titlebar.addEventListener(name,()=>{drag=null;});
  let resizing = null;
  player.addEventListener('pointerdown',event=>{
    const handle=event.target.closest('.music-resize');
    if(!handle||event.button!==0||player.classList.contains('music-expanded'))return;
    event.preventDefault();
    const rect=player.getBoundingClientRect();
    resizing={id:event.pointerId,edge:handle.dataset.edge,x:event.clientX,y:event.clientY,left:rect.left,top:rect.top,right:rect.right,bottom:rect.bottom};
    player.style.transform='none';player.style.left=`${rect.left}px`;player.style.top=`${rect.top}px`;
    player.style.width=`${rect.width}px`;player.style.height=`${rect.height}px`;
    player.classList.add('music-resizing');handle.setPointerCapture(event.pointerId);
  });
  player.addEventListener('pointermove',event=>{
    if(!resizing||resizing.id!==event.pointerId)return;
    const r=resizing,dx=event.clientX-r.x,dy=event.clientY-r.y;
    const minW=Math.min(360,innerWidth),minH=Math.min(350,innerHeight);
    let left=r.left,top=r.top,right=r.right,bottom=r.bottom;
    if(r.edge.includes('e'))right=Math.max(left+minW,Math.min(innerWidth,r.right+dx));
    if(r.edge.includes('w'))left=Math.min(right-minW,Math.max(0,r.left+dx));
    if(r.edge.includes('s'))bottom=Math.max(top+minH,Math.min(innerHeight,r.bottom+dy));
    if(r.edge.includes('n'))top=Math.min(bottom-minH,Math.max(0,r.top+dy));
    Object.assign(player.style,{left:`${left}px`,top:`${top}px`,width:`${right-left}px`,height:`${bottom-top}px`});
  });
  for(const name of ['pointerup','pointercancel','lostpointercapture'])player.addEventListener(name,()=>{resizing=null;player.classList.remove('music-resizing');});
  window.addEventListener('resize',()=>{player.style.left='';player.style.top='';player.style.transform='';player.style.width='';player.style.height='';});
  renderList();
  updateRestoreButton();
  load(true);
})();
