/* Score reader prototype.
   It reads a cropped scoreboard area with OCR. All video stays in the browser. */
(function () {
  'use strict';

  var $ = function (s) { return document.querySelector(s); };
  var fileInput = $('#srFile');
  var video = $('#srVideo');
  var canvas = $('#srCanvas');
  var ctx = canvas.getContext('2d');
  var stage = $('#srStage');
  var frame = $('#srFrame');
  var boxLeft = $('#srBoxLeft');
  var boxRight = $('#srBoxRight');
  var boxTimer = $('#srBoxTimer');
  var controls = $('#srControls');
  var readBtn = $('#srRead');
  var cancelBtn = $('#srCancel');
  var captureBtn = $('#srCapture');
  var stopBtn = $('#srStop');
  var statusEl = $('#srStatus');
  var progress = $('#srProgress');
  var bar = $('#srBar');
  var resultsHost = $('#srResults');
  var tableBody = $('#srTable tbody');
  var summary = $('#srSummary');
  var timeEl = $('#srTime');
  var sourceNote = $('#srSourceNote');
  var stepInput = $('#srStep');

  var mode = '';              // image, video or capture
  var image = null;
  var objectUrl = '';
  var stream = null;
  var liveTimer = null;
  var selections = { left: null, right: null, timer: null }; // fractions of the frame: x, y, w, h
  var activeSide = 'left';
  var drag = null;
  var worker = null;
  var busy = false;
  var cancelled = false;
  var results = [];
  var captureStarted = 0;

  function setStatus(text, isError) {
    statusEl.textContent = text || '';
    statusEl.classList.toggle('err', !!isError);
  }

  function setProgress(ratio) {
    bar.style.width = Math.max(0, Math.min(1, ratio || 0)) * 100 + '%';
  }

  function updateReadState() {
    readBtn.disabled = !mode || !selections.left || !selections.right || !selections.timer || busy;
    cancelBtn.hidden = !busy;
    readBtn.hidden = busy;
  }

  function setBusy(value) {
    busy = value;
    captureBtn.disabled = value;
    stopBtn.disabled = value;
    fileInput.disabled = value;
    updateReadState();
  }

  function resetResults() {
    results = [];
    tableBody.innerHTML = '';
    resultsHost.hidden = true;
    summary.textContent = '';
    setProgress(0);
  }

  function clearSource() {
    stopCapture(true);
    if (objectUrl) { URL.revokeObjectURL(objectUrl); objectUrl = ''; }
    video.removeAttribute('src');
    video.load();
    image = null;
    mode = '';
    selections = { left: null, right: null, timer: null };
    activeSide = 'left';
    boxLeft.hidden = true;
    boxRight.hidden = true;
    boxTimer.hidden = true;
    stage.hidden = true;
    controls.hidden = true;
    readBtn.disabled = true;
    setStatus('');
    resetResults();
  }

  function showSource(name) {
    sourceNote.textContent = name;
    stage.hidden = false;
    controls.hidden = false;
    updateReadState();
  }

  function drawVideo() {
    if (!video.videoWidth || !video.videoHeight) return;
    var max = 960;
    var w = Math.min(max, video.videoWidth);
    var h = Math.round(w * video.videoHeight / video.videoWidth);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    ctx.drawImage(video, 0, 0, w, h);
  }

  function drawImageFrame() {
    if (!image || !image.naturalWidth) return;
    var max = 960;
    var w = Math.min(max, image.naturalWidth);
    var h = Math.round(w * image.naturalHeight / image.naturalWidth);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    ctx.drawImage(image, 0, 0, w, h);
  }

  function drawCurrent() {
    if (mode === 'image') drawImageFrame();
    else drawVideo();
  }

  function timeLabel(t) {
    var s = Math.max(0, Math.round(t || 0));
    var m = Math.floor(s / 60);
    return m + ':' + ('0' + (s % 60)).slice(-2);
  }

  function placeBox(el, selection) {
    if (!selection || selection.w < .005 || selection.h < .005) { el.hidden = true; return; }
    el.hidden = false;
    el.style.left = selection.x * 100 + '%';
    el.style.top = selection.y * 100 + '%';
    el.style.width = selection.w * 100 + '%';
    el.style.height = selection.h * 100 + '%';
  }

  function setBoxes() {
    placeBox(boxLeft, selections.left);
    placeBox(boxRight, selections.right);
    placeBox(boxTimer, selections.timer);
  }

  function pointOf(e) {
    var r = canvas.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
      y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))
    };
  }

  canvas.addEventListener('pointerdown', function (e) {
    if (!mode || busy) return;
    e.preventDefault();
    // A new drag starts all boxes again, so a bad set is easy to replace.
    if (selections.left && selections.right && selections.timer) {
      selections = { left: null, right: null, timer: null };
      activeSide = 'left';
      setBoxes();
    }
    var p = pointOf(e);
    drag = { x: p.x, y: p.y, side: activeSide };
    selections[activeSide] = { x: p.x, y: p.y, w: 0, h: 0 };
    canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
    setBoxes();
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!drag) return;
    e.preventDefault();
    var p = pointOf(e);
    selections[drag.side] = {
      x: Math.min(drag.x, p.x),
      y: Math.min(drag.y, p.y),
      w: Math.abs(p.x - drag.x),
      h: Math.abs(p.y - drag.y)
    };
    setBoxes();
  });
  canvas.addEventListener('pointerup', function (e) {
    if (!drag) return;
    var side = drag.side;
    drag = null;
    var sel = selections[side];
    if (!sel || sel.w < .005 || sel.h < .005) {
      selections[side] = null;
      setBoxes();
      setStatus('Drag a larger box around the score.');
    } else if (selections.left && selections.right && selections.timer) {
      activeSide = 'left';
      setStatus('All three boxes selected. Press Read score.');
    } else {
      activeSide = !selections.left ? 'left' : !selections.right ? 'right' : 'timer';
      setStatus(!selections.left ? 'Draw the left score.' : !selections.right ? 'Left score selected. Draw the right score.' : 'Both scores selected. Draw the clock.');
    }
    updateReadState();
  });
  canvas.addEventListener('pointercancel', function () { drag = null; });

  function seekTo(t) {
    return new Promise(function (resolve) {
      if (!isFinite(video.duration)) { resolve(); return; }
      var target = Math.max(0, Math.min(video.duration, t));
      if (target === 0) target = 0.01;
      if (video.readyState >= 2 && Math.abs(video.currentTime - target) < 0.04) { resolve(); return; }
      var done = function () { video.removeEventListener('seeked', done); resolve(); };
      video.addEventListener('seeked', done);
      video.currentTime = target;
    });
  }

  function makeCrop(side) {
    var selection = selections[side];
    if (!selection) return null;
    var vw = mode === 'image' ? image.naturalWidth : video.videoWidth;
    var vh = mode === 'image' ? image.naturalHeight : video.videoHeight;
    if (!vw || !vh) return null;
    var sx = Math.max(0, Math.round(selection.x * vw));
    var sy = Math.max(0, Math.round(selection.y * vh));
    var sw = Math.max(1, Math.round(selection.w * vw));
    var sh = Math.max(1, Math.round(selection.h * vh));
    var scale = Math.max(2, Math.min(6, 360 / Math.max(1, sw)));
    var out = document.createElement('canvas');
    out.width = Math.round(sw * scale);
    out.height = Math.round(sh * scale);
    var c = out.getContext('2d');
    c.imageSmoothingEnabled = true;
    var source = mode === 'image' ? image : video;
    c.drawImage(source, sx, sy, sw, sh, 0, 0, out.width, out.height);
    return out;
  }

  function dataOf(result) {
    return result && result.data ? result.data : result;
  }

  function sideDigit(result, side) {
    var data = dataOf(result);
    if (!data) return '';
    var text = String(data.text || '');
    var words = Array.isArray(data.words) ? data.words : [];
    var singles = words.map(function (w) {
      var t = String(w && w.text || '').trim();
      var box = w && w.bbox;
      return { text: t, x: box && typeof box.x0 === 'number' ? box.x0 : 0, h: box && typeof box.y1 === 'number' ? box.y1 - box.y0 : 0 };
    }).filter(function (w) { return /^[0-9]$/.test(w.text) && w.h > 0; });
    if (singles.length) {
      var tallest = 0;
      singles.forEach(function (w) { if (w.h > tallest) tallest = w.h; });
      var tall = singles.filter(function (w) { return w.h >= tallest * .85; });
      tall.sort(function (a, b) { return a.x - b.x; });
      return side === 'left' ? tall[0].text : tall[tall.length - 1].text;
    }
    var digits = text.replace(/\D/g, '');
    if (!digits) return '';
    return side === 'left' ? digits.charAt(0) : digits.charAt(digits.length - 1);
  }

  function timerText(result) {
    var data = dataOf(result);
    if (!data) return '';
    var text = String(data.text || '').replace(/\s+/g, '').replace(/\+/g, '');
    var match = text.match(/(\d{1,2}):(\d{2})/);
    if (match) return match[1] + ':' + match[2];
    var digits = text.replace(/\D/g, '');
    if (!digits) return '';
    if (digits.length <= 2) return '0:' + ('0' + digits).slice(-2);
    return String(Number(digits.slice(0, -2))) + ':' + digits.slice(-2);
  }

  function readBoxes(w) {
    var left = makeCrop('left'), right = makeCrop('right'), timer = makeCrop('timer');
    if (!left || !right || !timer) return Promise.reject(new Error('A selected box is empty.'));
    return w.recognize(left).then(function (a) {
      return w.recognize(right).then(function (b) {
        return w.recognize(timer).then(function (c) {
          return { left: a, right: b, timer: c };
        });
      });
    });
  }

  function addResult(seconds, pair) {
    var leftData = dataOf(pair && pair.left), rightData = dataOf(pair && pair.right), timerData = dataOf(pair && pair.timer);
    var leftText = String(leftData && leftData.text || '').replace(/\s+/g, ' ').trim();
    var rightText = String(rightData && rightData.text || '').replace(/\s+/g, ' ').trim();
    var timerRaw = String(timerData && timerData.text || '').replace(/\s+/g, ' ').trim();
    var raw = [leftText, rightText, timerRaw].filter(Boolean).join(' | ');
    var left = sideDigit(pair && pair.left, 'left');
    var right = sideDigit(pair && pair.right, 'right');
    var score = left !== '' && right !== '' ? left + '–' + right : '';
    var timer = timerText(pair && pair.timer);
    var confs = [leftData, rightData, timerData].map(function (d) {
      return d && typeof d.confidence === 'number' ? Math.round(d.confidence) : null;
    }).filter(function (c) { return c != null; });
    var conf = confs.length ? Math.min.apply(null, confs) : null;
    var row = { t: seconds, text: raw, score: score, timer: timer, confidence: conf };
    results.push(row);
    var tr = document.createElement('tr');
    tr.innerHTML = '<td>' + timeLabel(seconds) + '</td>' +
      '<td><b>' + (score || '—') + '</b></td>' +
      '<td>' + (timer || '—') + '</td>' +
      '<td>' + esc(raw || '—') + '</td>' +
      '<td class="num">' + (conf == null ? '—' : conf + '%') + '</td>';
    if (mode === 'video') {
      tr.title = 'Show this frame';
      tr.addEventListener('click', function () {
        seekTo(seconds).then(function () { drawVideo(); timeEl.textContent = timeLabel(seconds); });
      });
    }
    tableBody.appendChild(tr);
    resultsHost.hidden = false;
    var best = results.filter(function (r) { return r.score; }).slice(-1)[0];
    var lastTimer = results.filter(function (r) { return r.timer; }).slice(-1)[0];
    summary.textContent = results.length + ' reading' + (results.length === 1 ? '' : 's') +
      (best ? ' · latest score ' + best.score : '') +
      (lastTimer ? ' · timer ' + lastTimer.timer : '') +
      (conf == null ? '' : ' · last confidence ' + conf + '%');
  }

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function ensureWorker() {
    if (worker) return Promise.resolve(worker);
    if (!window.Tesseract) return Promise.reject(new Error('The OCR library did not load. Check the internet connection and reload.'));
    setStatus('Loading OCR. This can take a few seconds…');
    return window.Tesseract.createWorker('eng', 1, {
      logger: function (m) {
        if (m && m.status === 'recognizing text') setStatus('Reading…');
      }
    }).then(function (w) {
      return w.setParameters({
        tessedit_pageseg_mode: '8',
        tessedit_char_whitelist: '0123456789:'
      }).then(function () {
        worker = w;
        return w;
      });
    });
  }

  function sampleStep() {
    var n = Number(stepInput.value);
    return isFinite(n) && n >= 1 ? Math.min(60, Math.floor(n)) : 5;
  }

  function startVideoRead() {
    if (mode !== 'video' || !video.duration || !isFinite(video.duration)) return;
    var times = [];
    var step = sampleStep();
    for (var t = 0; t <= video.duration && times.length < 60; t += step) times.push(t);
    if (times.length === 1) times.push(Math.min(video.duration, .1));
    setBusy(true);
    cancelled = false;
    resetResults();
    ensureWorker().then(function (w) {
      var i = 0;
      function next() {
        if (cancelled || i >= times.length) {
          setBusy(false);
          setStatus(cancelled ? 'Stopped.' : 'Done. ' + results.length + ' frames read.');
          setProgress(cancelled ? 0 : 1);
          return;
        }
        var t = times[i];
        seekTo(t).then(function () {
          drawVideo();
          timeEl.textContent = timeLabel(t);
          return readBoxes(w);
        }).then(function (pair) {
          if (cancelled) return;
          addResult(t, pair);
          i++;
          setProgress(i / times.length);
          setStatus('Read ' + i + ' of ' + times.length + ' frames.');
          next();
        }).catch(function (err) {
          setBusy(false);
          setStatus(err && err.message ? err.message : 'Could not read this frame.', true);
        });
      }
      next();
    }).catch(function (err) {
      setBusy(false);
      setStatus(err && err.message ? err.message : 'Could not start OCR.', true);
    });
  }

  function startCaptureRead() {
    if (!stream) { setStatus('Start a screen capture first.', true); return; }
    setBusy(true);
    cancelled = false;
    resetResults();
    captureStarted = Date.now();
    var step = sampleStep();
    ensureWorker().then(function (w) {
      function next() {
        if (cancelled || !stream) {
          setBusy(false);
          setStatus('Stopped. ' + results.length + ' frames read.');
          return;
        }
        drawVideo();
        readBoxes(w).then(function (pair) {
          if (cancelled || !stream) return;
          addResult((Date.now() - captureStarted) / 1000, pair);
          timeEl.textContent = timeLabel((Date.now() - captureStarted) / 1000);
          setStatus('Live. ' + results.length + ' readings. Next in ' + step + 's.');
          setTimeout(next, step * 1000);
        }).catch(function () {
          setBusy(false);
          setStatus('Could not read the captured frame.', true);
        });
      }
      setStatus('Reading the captured screen…');
      next();
    }).catch(function (err) {
      setBusy(false);
      setStatus(err && err.message ? err.message : 'Could not start OCR.', true);
    });
  }

  readBtn.addEventListener('click', function () {
    if (busy) return;
    if (!selections.left || !selections.right || !selections.timer) { setStatus('Draw a box on each score and on the clock first.', true); return; }
    if (mode === 'video') startVideoRead();
    else if (mode === 'capture') startCaptureRead();
    else if (mode === 'image') {
      setBusy(true);
      resetResults();
      ensureWorker().then(function (w) {
        return readBoxes(w);
      }).then(function (pair) {
        addResult(0, pair);
        setBusy(false);
        setStatus('Done. One image read.');
        setProgress(1);
      }).catch(function (err) {
        setBusy(false);
        setStatus(err && err.message ? err.message : 'Could not read this image.', true);
      });
    }
  });

  cancelBtn.addEventListener('click', function () {
    cancelled = true;
    setBusy(false);
    setStatus('Stopped.');
  });

  fileInput.addEventListener('change', function () {
    var file = fileInput.files && fileInput.files[0];
    if (!file) return;
    clearSource();
    resetResults();
    setStatus('');
    if (/^image\//.test(file.type)) {
      mode = 'image';
      var img = new Image();
      objectUrl = URL.createObjectURL(file);
      img.onload = function () {
        image = img;
        drawImageFrame();
        showSource(file.name + ' · image');
      };
      img.onerror = function () { setStatus('Could not open this image.', true); };
      img.src = objectUrl;
      return;
    }
    if (!/^video\//.test(file.type)) { setStatus('Choose a video or image file.', true); return; }
    mode = 'video';
    objectUrl = URL.createObjectURL(file);
    video.src = objectUrl;
    video.onloadedmetadata = function () {
      seekTo(0).then(function () {
        drawVideo();
        timeEl.textContent = '0:00';
        showSource(file.name);
      });
    };
    video.onerror = function () { setStatus('Could not open this video. Try MP4 or WebM.', true); };
    video.load();
  });

  function startLiveDraw() {
    stopLiveDraw();
    liveTimer = setInterval(function () {
      if (mode === 'capture' && stream) drawVideo();
    }, 250);
  }

  function stopLiveDraw() {
    if (liveTimer) { clearInterval(liveTimer); liveTimer = null; }
  }

  function stopCapture(quiet) {
    cancelled = true;
    stopLiveDraw();
    if (stream) {
      stream.getTracks().forEach(function (t) { t.stop(); });
      stream = null;
    }
    if (video.srcObject) {
      video.pause();
      video.srcObject = null;
    }
    captureBtn.hidden = false;
    stopBtn.hidden = true;
    if (!quiet) {
      setBusy(false);
      setStatus('Capture stopped.');
    }
  }

  captureBtn.addEventListener('click', function () {
    if (busy) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      setStatus('This browser cannot capture a screen. Use Chrome or Edge on a computer.', true);
      return;
    }
    clearSource();
    resetResults();
    navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 5 }, audio: false }).then(function (s) {
      stream = s;
      mode = 'capture';
      video.srcObject = s;
      video.muted = true;
      video.play().then(function () {
        captureBtn.hidden = true;
        stopBtn.hidden = false;
        if (s.getVideoTracks()[0]) {
          s.getVideoTracks()[0].addEventListener('ended', function () { stopCapture(false); });
        }
        startLiveDraw();
        drawVideo();
        showSource('Screen capture');
        timeEl.textContent = '0:00';
        setStatus('Screen captured. Draw a box around the score.');
      }).catch(function (err) {
        stopCapture(true);
        setStatus(err && err.message ? err.message : 'Could not play the capture.', true);
      });
    }).catch(function (err) {
      stopCapture(true);
      setStatus(err && err.name === 'NotAllowedError'
        ? 'Screen capture was blocked. Open this page in its own tab and allow screen sharing.'
        : 'Could not capture the screen: ' + (err && err.message ? err.message : 'unknown error'), true);
    });
  });

  stopBtn.addEventListener('click', function () { stopCapture(false); });

  $('#srCsv').addEventListener('click', function () {
    if (!results.length) return;
    var lines = [['Seconds', 'Score', 'Timer', 'OCR text', 'Confidence']];
    results.forEach(function (r) {
      lines.push([r.t.toFixed(1), r.score, r.timer, r.text, r.confidence == null ? '' : r.confidence]);
    });
    var csv = lines.map(function (row) {
      return row.map(function (v) {
        var s = String(v == null ? '' : v);
        return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(',');
    }).join('\r\n');
    var blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'score-reader.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  });

  window.addEventListener('beforeunload', function () {
    stopCapture(true);
    if (worker) { try { worker.terminate(); } catch (e) {} }
  });
})();
