// Works for requests and for WebSocket handshakes. Our own cookies only contain
// letters, digits, dots, dashes and underscores, so nothing has to be decoded.
export function readCookie({ headers }, name) {
  const cookies = (headers.cookie || '').split('; ');
  return cookies.find((cookie) => cookie.startsWith(`${name}=`))?.slice(name.length + 1);
}
