
(() => {
  const db = window.gusSupabase;
  if (!db) return;

  const ids = {
    hero_eyebrow: 'homeEyebrowText',
    hero_heading: 'homeHeading1',
    hero_highlight: 'homeHeading2',
    hero_paragraph: 'homeParagraph',
    hero_button_primary: 'homeButton1',
    hero_button_secondary: 'homeButton2',
    hero_banner: 'homeBanner',
    hero_banner_alt: 'homeBanner'
  };

  async function loadHomepageContent() {
    const { data, error } = await db
      .from('gus_homepage_content')
      .select('content_key, content_value');

    if (error) {
      console.error('Homepage load error:', error.message);
      return;
    }

    (data || []).forEach(item => {
      const id = ids[item.content_key];
      const element = id ? document.getElementById(id) : null;
      const value = item.content_value;

      if (!element || !value) return;

      if (item.content_key === 'hero_banner') {
        try {
          const url = new URL(value, window.location.href);
          if (url.protocol === 'https:' || url.origin === window.location.origin) {
            element.src = url.href;
          }
        } catch {
          console.warn('Invalid banner URL');
        }
      } else if (item.content_key === 'hero_banner_alt') {
        element.alt = value;
      } else if (item.content_key === 'hero_button_primary' ||
                 item.content_key === 'hero_button_secondary') {
        element.textContent = value;
        if (item.content_key === 'hero_button_primary') {
          const arrow = document.createElement('span');
          arrow.textContent = ' →';
          element.appendChild(arrow);
        }
      } else {
        element.textContent = value;
      }
    });
  }

  document.addEventListener('DOMContentLoaded', loadHomepageContent);
})();
