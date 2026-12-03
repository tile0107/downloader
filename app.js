let foundVideos = [];

const urlsInput = document.getElementById('urls');
const resultsDiv = document.getElementById('results');

document.getElementById('btn-fetch').addEventListener('click', processLinks);
document.getElementById('btn-download-all').addEventListener('click', downloadAll);
document.getElementById('btn-clear').addEventListener('click', () => {
  urlsInput.value = '';
  resultsDiv.innerHTML = '';
  foundVideos = [];
});

function extractTweetPath(url) {
  try {
    const parsed = new URL(url.trim());
    const match = parsed.pathname.match(/\/([^/]+)\/status\/(\d+)/);
    if (match) return `${match[1]}/status/${match[2]}`;
  } catch (e) {}
  return null;
}

async function fetchTweetMedia(path) {
  // Próba 1: FixTweet API
  try {
    const res = await fetch(`https://api.fxtwitter.com/${path}`);
    if (res.ok) {
      const data = await res.json();
      const videos = data?.tweet?.media?.videos;
      if (videos && videos.length > 0) {
        return {
          author: data.tweet.author.screen_name,
          id: data.tweet.id,
          text: data.tweet.text || 'Brak opisu',
          videos: videos.map(v => ({
            url: v.url,
            label: `${v.width}x${v.height}`
          }))
        };
      }
    }
  } catch (e) {}

  // Próba 2 (fallback): VxTwitter API
  const resVx = await fetch(`https://api.vxtwitter.com/${path}`);
  if (!resVx.ok) throw new Error('API error');
  const dataVx = await resVx.json();
  const media = (dataVx.media_extended || []).filter(m => m.type === 'video' || m.type === 'gif');

  if (media.length === 0) return null;

  return {
    author: dataVx.user_screen_name,
    id: dataVx.tweetID,
    text: dataVx.text || 'Brak opisu',
    videos: media.map(m => ({
      url: m.url,
      label: m.size ? `${m.size.width}x${m.size.height}` : 'MP4'
    }))
  };
}

async function processLinks() {
  const lines = urlsInput.value.split('\n').map(l => l.trim()).filter(Boolean);
  resultsDiv.innerHTML = '';
  foundVideos = [];

  if (lines.length === 0) return;

  for (const line of lines) {
    const path = extractTweetPath(line);
    const card = document.createElement('div');
    card.className = 'card';

    if (!path) {
      card.innerHTML = `<div class="info error">Nieprawidłowy link: ${line}</div>`;
      resultsDiv.appendChild(card);
      continue;
    }

    card.innerHTML = `<div class="info">Szukam wideo dla <b>${path}</b>...</div>`;
    resultsDiv.appendChild(card);

    try {
      const result = await fetchTweetMedia(path);

      if (!result) {
        card.innerHTML = `<div class="info error">Brak wideo w poście: ${line}</div>`;
        continue;
      }

      result.videos.forEach((vid, idx) => {
        const filename = `${result.author}_${result.id}_${idx + 1}.mp4`;
        foundVideos.push({ url: vid.url, filename });

        const itemCard = idx === 0 ? card : document.createElement('div');
        itemCard.className = 'card';

        const infoDiv = document.createElement('div');
        infoDiv.className = 'info';
        infoDiv.innerHTML = `
          <div class="author">@${result.author} (${vid.label})</div>
          <div class="text"></div>
        `;
        infoDiv.querySelector('.text').textContent = result.text;

        const dlLink = document.createElement('a');
        dlLink.className = 'dl-btn';
        dlLink.href = vid.url;
        dlLink.target = '_blank';
        dlLink.rel = 'noopener';
        dlLink.textContent = 'Pobierz MP4';
        dlLink.addEventListener('click', (e) => forceDownload(e, vid.url, filename));

        itemCard.innerHTML = '';
        itemCard.appendChild(infoDiv);
        itemCard.appendChild(dlLink);

        if (idx > 0) resultsDiv.appendChild(itemCard);
      });
    } catch (err) {
      card.innerHTML = `<div class="info error">Błąd pobierania danych dla: ${line}</div>`;
    }
  }
}

async function forceDownload(event, url, filename) {
  event.preventDefault();
  try {
    const response = await fetch(url);
    const blob = await response.blob();
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(blobUrl);
  } catch (e) {
    window.open(url, '_blank');
  }
}

async function downloadAll() {
  if (foundVideos.length === 0) {
    await processLinks();
  }
  for (const v of foundVideos) {
    await forceDownload(new Event('click'), v.url, v.filename);
    await new Promise(r => setTimeout(r, 600));
  }
}