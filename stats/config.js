export const local = ['127.0.0.1','localhost'].includes(location.hostname)
export const api = local ? location.origin : 'https://wu-home-visitors-618.wu030618.workers.dev'
