const hour = 60 * 60 * 1000
const number = new Intl.NumberFormat('en-US')

function validCounts(data) {
  return [data?.stargazers_count, data?.forks_count].every(
    count => Number.isSafeInteger(count) && count >= 0
  )
}

function render(element, data) {
  const { stargazers_count: stars, forks_count: forks, timestamp } = data
  element.textContent = `${number.format(stars)} GitHub star${stars === 1 ? '' : 's'} · ${number.format(forks)} fork${forks === 1 ? '' : 's'}`
  element.title = 'GitHub · ' + new Date(timestamp).toLocaleString('en-GB')
}

async function updateCounts(element) {
  const repo = element.dataset.githubRepo
  const key = 'github-counts:' + repo
  try {
    const cached = JSON.parse(localStorage.getItem(key))
    if (validCounts(cached) && Number.isSafeInteger(cached.timestamp) &&
        cached.timestamp > 0 && cached.timestamp <= Date.now()) {
      render(element, cached)
      if (Date.now() - cached.timestamp < hour) return
    }
  } catch {
    // Storage can be disabled or contain invalid JSON.
  }

  try {
    const response = await fetch('https://api.github.com/repos/' + repo, {
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(8000)
    })
    if (!response.ok) return
    const { stargazers_count, forks_count } = await response.json()
    const data = { stargazers_count, forks_count, timestamp: Date.now() }
    if (!validCounts(data)) return
    render(element, data)
    localStorage.setItem(key, JSON.stringify(data))
  } catch {
    // Keep the last available counts if GitHub or storage is unavailable.
  }
}

document.querySelectorAll('[data-github-repo]').forEach(updateCounts)
