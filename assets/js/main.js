document.addEventListener('DOMContentLoaded', function () {

  // Set initial width to 0 for skill bar animation
  document.querySelectorAll('.level-bar-inner').forEach(function (bar) {
    bar.style.width = '0';
  });

  // Animate skill bars on page load
  window.addEventListener('load', function () {
    document.querySelectorAll('.level-bar-inner').forEach(function (bar) {
      var level = bar.getAttribute('data-level');
      bar.style.transition = 'width 0.8s ease';
      bar.style.width = level;
    });
  });

  // Smooth scroll for anchor links with focus management
  document.querySelectorAll('a[href^="#"]').forEach(function (link) {
    link.addEventListener('click', function (e) {
      var targetId = this.getAttribute('href').substring(1);
      var target = document.getElementById(targetId);
      if (target) {
        e.preventDefault();
        var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
        if (!target.hasAttribute('tabindex')) {
          target.setAttribute('tabindex', '-1');
        }
        target.focus();
      }
    });
  });

  // ======= Theme Switcher =======
  var THEME_KEY = 'theme-preference';
  var LABELS = { light: 'Light', dark: 'Dark', system: 'System' };
  var toggleBtn = document.getElementById('theme-toggle-btn');
  var dropdown = document.getElementById('theme-dropdown');
  var themeColorMeta = document.getElementById('theme-color-meta');
  var options = document.querySelectorAll('.theme-option');
  var darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

  function getStoredPreference() {
    try {
      return localStorage.getItem(THEME_KEY) || 'system';
    } catch (e) {
      return 'system';
    }
  }

  function applyTheme(preference) {
    var resolved = preference === 'system' ? (darkQuery.matches ? 'dark' : 'light') : preference;
    var root = document.documentElement;
    root.setAttribute('data-theme', resolved);

    if (themeColorMeta) {
      var chrome = getComputedStyle(root).getPropertyValue('--chrome-color').trim();
      if (chrome) themeColorMeta.setAttribute('content', chrome);
    }

    if (toggleBtn) {
      toggleBtn.setAttribute('data-pref', preference);
      toggleBtn.setAttribute('aria-label', 'Theme: ' + LABELS[preference]);
    }

    options.forEach(function (opt) {
      opt.setAttribute('aria-pressed', opt.getAttribute('data-theme-option') === preference ? 'true' : 'false');
    });
  }

  function setPreference(preference) {
    try {
      localStorage.setItem(THEME_KEY, preference);
    } catch (e) {
      // localStorage unavailable
    }
    applyTheme(preference);
  }

  function setOpen(open) {
    if (!toggleBtn || !dropdown) return;
    dropdown.classList.toggle('open', open);
    toggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  if (toggleBtn && dropdown) {
    toggleBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      setOpen(!dropdown.classList.contains('open'));
    });

    // Close when keyboard focus moves to something outside the toggle.
    // A null relatedTarget (e.g. Safari clicks, which don't focus buttons)
    // is left to the click handlers below.
    toggleBtn.parentNode.addEventListener('focusout', function (e) {
      if (e.relatedTarget && !this.contains(e.relatedTarget)) setOpen(false);
    });

    // Close when clicking anywhere else
    document.addEventListener('click', function () {
      setOpen(false);
    });

    // Close on Escape and return focus to the toggle
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && dropdown.classList.contains('open')) {
        setOpen(false);
        toggleBtn.focus();
      }
    });
  }

  options.forEach(function (opt) {
    opt.addEventListener('click', function (e) {
      e.stopPropagation();
      setPreference(this.getAttribute('data-theme-option'));
      setOpen(false);
      if (toggleBtn) toggleBtn.focus();
    });
  });

  // Follow system changes while the preference is "system"
  darkQuery.addEventListener('change', function () {
    if (getStoredPreference() === 'system') applyTheme('system');
  });

  // Sync controls with the theme the inline <head> script already applied
  applyTheme(getStoredPreference());

});
