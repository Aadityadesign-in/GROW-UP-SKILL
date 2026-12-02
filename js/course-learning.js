
(() => {
  const db = window.gusSupabase;
  const host = document.getElementById('gusLearningContent');

  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;',
    '"': '&quot;', "'": '&#39;'
  }[c]));

  const msg = t => {
    host.innerHTML = `
      <div class="empty-state">
        <h2>${esc(t)}</h2>
        <p>Return to My Courses and try again.</p>
        <a class="gold-button" href="my-courses.html">My Courses</a>
      </div>`;
  };

  // Convert supported YouTube links into embed URLs.
  
function getYouTubeEmbed(url) {
  try {
    const u = new URL(url.trim());

    if (u.protocol !== 'https:') return null;

    let videoId = '';

    if (u.hostname === 'youtu.be') {
      videoId = u.pathname.split('/')[1] || '';
    } else if (
      ['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(u.hostname)
    ) {
      if (u.pathname === '/watch') {
        videoId = u.searchParams.get('v') || '';
      } else if (u.pathname.startsWith('/embed/')) {
        videoId = u.pathname.split('/')[2] || '';
      } else if (u.pathname.startsWith('/shorts/')) {
        videoId = u.pathname.split('/')[2] || '';
      }
    }

    if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) return null;

    return `https://www.youtube.com/embed/${videoId}`;

  } catch {
    return null;
  }
}


  async function init() {
    if (!db || !host) return;

    const { data: { user }, error: ue } = await db.auth.getUser();

    if (ue || !user) {
      location.replace('login.html');
      return;
    }

    const courseId = new URLSearchParams(location.search).get('course');

    if (!courseId) {
      msg('Course not specified');
      return;
    }

    const now = new Date();

    const { data: assignments, error: ae } = await db
      .from('student_packages')
      .select('package_id,starts_at,ends_at,status')
      .eq('user_id', user.id)
      .eq('status', 'active');

    if (ae) {
      msg('Could not verify your package access');
      return;
    }

    const activePackageIds = (assignments || [])
      .filter(a =>
        (!a.starts_at || new Date(a.starts_at) <= now) &&
        (!a.ends_at || new Date(a.ends_at) >= now)
      )
      .map(a => a.package_id);

    if (!activePackageIds.length) {
      msg('No active package access found');
      return;
    }

    const { data: mapping, error: me } = await db
      .from('gus_package_courses')
      .select('course_id')
      .eq('course_id', courseId)
      .in('package_id', activePackageIds)
      .limit(1);

    if (me || !mapping?.length) {
      msg('This course is not included in your active package');
      return;
    }

    const { data: course, error: ce } = await db
      .from('courses')
      .select('id,title,description,is_published')
      .eq('id', courseId)
      .eq('is_published', true)
      .maybeSingle();

    if (ce || !course) {
      msg('Course is unavailable or unpublished');
      return;
    }

    const { data: lessons, error: le } = await db
      .from('lessons')
      .select('id,title,description,content_url,sort_order')
      .eq('course_id', courseId)
      .eq('is_published', true)
      .order('sort_order');

    if (le) {
      msg('Could not load lessons');
      return;
    }

    const lessonIds = (lessons || []).map(l => l.id);
    let done = [];

    if (lessonIds.length) {
      const { data, error: pe } = await db
        .from('lesson_progress')
        .select('lesson_id,completed_at')
        .eq('user_id', user.id)
        .in('lesson_id', lessonIds);

      if (pe) {
        msg('Could not load lesson progress');
        return;
      }

      done = data || [];
    }

    const completed = new Set(done.map(x => x.lesson_id));

    let selectedLesson = lessons?.[0] || null;

    function renderPlayer(lesson) {
      if (!lesson) {
        return `
          <div class="empty-state">
            <h2>No lessons available</h2>
            <p>Published lessons will appear here.</p>
          </div>`;
      }

      const url = lesson.content_url || '';
      const embed = getYouTubeEmbed(url);
      

let media = '';

if (url) {
  let embedUrl = '';

  try {
    const parsed = new URL(url.trim());

    if (
      parsed.protocol === 'https:' &&
      ['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(parsed.hostname) &&
      parsed.pathname.startsWith('/embed/')
    ) {
      embedUrl = parsed.href;
    } else if (
      parsed.protocol === 'https:' &&
      parsed.hostname === 'youtu.be'
    ) {
      const id = parsed.pathname.split('/')[1];
      if (/^[a-zA-Z0-9_-]{11}$/.test(id)) {
        embedUrl = `https://www.youtube.com/embed/${id}`;
      }
    } else if (
      parsed.protocol === 'https:' &&
      ['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(parsed.hostname) &&
      parsed.pathname === '/watch'
    ) {
      const id = parsed.searchParams.get('v');
      if (id && /^[a-zA-Z0-9_-]{11}$/.test(id)) {
        embedUrl = `https://www.youtube.com/embed/${id}`;
      }
    }
  } catch (e) {
    console.error('Invalid video URL', e);
  }

  media = embedUrl
    ? `
      <div style="position:relative;width:100%;max-width:800px;aspect-ratio:16/9;margin:20px auto">
        
<iframe
  src="${esc(embedUrl)}"
  title="YouTube video player"
  style="width:100%;height:100%;border:0"
  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
  referrerpolicy="origin"
  allowfullscreen>
</iframe>

      </div>`
    : '<p class="muted">Please enter a valid YouTube video URL.</p>';
} else {
  media = '<p class="muted">Video link not added yet.</p>';
}


      return `
        <section class="lesson-player" style="margin:24px 0;padding:20px;border:1px solid rgba(242,198,109,.2);border-radius:16px">
          <span class="eyebrow">NOW LEARNING</span>
          <h2>${esc(lesson.title)}</h2>
          <p>${esc(lesson.description || '')}</p>
          ${media}
          <div style="margin-top:18px">
            <button
              class="gold-button"
              id="playerMarkDone"
              data-id="${esc(lesson.id)}"
              ${completed.has(lesson.id) ? 'disabled' : ''}>
              ${completed.has(lesson.id) ? 'Completed ✓' : 'Mark Complete'}
            </button>
          </div>
        </section>`;
    }

    function render() {
      host.innerHTML = `
        <div class="page-heading">
          <span class="eyebrow">YOUR COURSE</span>
          <h1>${esc(course.title)}</h1>
          <p>${esc(course.description || '')}</p>
        </div>

        <div id="gusSelectedPlayer">
          ${renderPlayer(selectedLesson)}
        </div>

        <h2>Course Lessons</h2>

        <div class="lesson-list">
          ${lessons?.length
            ? lessons.map((l, i) => `
              <article class="lesson-card" style="margin-bottom:12px">
                <div>
                  <span class="lesson-number">${i + 1}</span>
                  <strong>${esc(l.title)}</strong>
                  <p>${esc(l.description || '')}</p>
                </div>
                <div class="lesson-actions">
                  <button
                    class="text-link select-lesson"
                    data-id="${esc(l.id)}">
                    ${selectedLesson?.id === l.id ? 'Playing Now' : 'Watch Lesson ▶'}
                  </button>
                  <span class="muted">
                    ${completed.has(l.id) ? 'Completed ✓' : 'Not completed'}
                  </span>
                </div>
              </article>
            `).join('')
            : `<div class="empty-state">
                <h2>No published lessons yet</h2>
                <p>The course instructor has not published lessons.</p>
              </div>`}
        </div>
      `;

      host.querySelectorAll('.select-lesson').forEach(btn => {
        btn.addEventListener('click', () => {
          selectedLesson = lessons.find(l => l.id === btn.dataset.id);
          render();
          document.getElementById('gusSelectedPlayer')
            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      });

      const markBtn = document.getElementById('playerMarkDone');

      if (markBtn) {
        markBtn.addEventListener('click', async () => {
          const lessonId = markBtn.dataset.id;

          markBtn.disabled = true;
          markBtn.textContent = 'Saving…';

          const { error } = await db
            .from('lesson_progress')
            .upsert(
              {
                user_id: user.id,
                lesson_id: lessonId,
                completed_at: new Date().toISOString()
              },
              { onConflict: 'user_id,lesson_id' }
            );

          if (error) {
            markBtn.disabled = false;
            markBtn.textContent = 'Mark Complete';
            alert('Progress could not be saved: ' + error.message);
            return;
          }

          completed.add(lessonId);
          render();
        });
      }
    }

    render();
  }

  init().catch(e => {
    console.error(e);
    msg('Unexpected error while loading course');
  });
})();
