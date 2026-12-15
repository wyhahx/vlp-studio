/* split.js — разбивка текста на слова и буквы с сохранением доступности.
   Родитель получает aria-label с оригиналом, буквы — aria-hidden. */
(function (global) {
  'use strict';

  function split(el, opts) {
    if (!el || el.dataset.splitDone === '1') return el;
    var mode = (opts && opts.mode) || 'chars';     // 'chars' | 'words'
    var original = el.textContent.replace(/\s+/g, ' ').trim();
    if (!original) return el;

    el.setAttribute('aria-label', original);
    el.dataset.splitDone = '1';
    el.textContent = '';

    var words = original.split(' ');
    var index = 0;

    words.forEach(function (word, wi) {
      var wordEl = document.createElement('span');
      wordEl.className = 'split-word';
      wordEl.setAttribute('aria-hidden', 'true');

      if (mode === 'words') {
        var w = document.createElement('span');
        w.className = 'split-piece';
        w.textContent = word;
        w.style.setProperty('--i', index++);
        wordEl.appendChild(w);
      } else {
        for (var i = 0; i < word.length; i++) {
          var ch = document.createElement('span');
          ch.className = 'split-piece';
          ch.textContent = word[i];
          ch.style.setProperty('--i', index++);
          wordEl.appendChild(ch);
        }
      }
      el.appendChild(wordEl);
      if (wi < words.length - 1) el.appendChild(document.createTextNode(' '));
    });

    return el;
  }

  function run(root) {
    (root || document).querySelectorAll('[data-split]').forEach(function (el) {
      split(el, { mode: el.getAttribute('data-split') || 'chars' });
    });
  }

  global.SplitText = { split: split, run: run };
})(window);
