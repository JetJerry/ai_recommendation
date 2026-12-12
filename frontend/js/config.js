window.BR_CONFIG = {
  apiBaseUrl: ['localhost', '127.0.0.1'].includes(location.hostname)
    ? `${location.protocol}//${location.hostname}:8000`
    : ''
};
