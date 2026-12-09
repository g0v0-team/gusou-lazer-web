/**
 * 给已更新的静态资源追加时间戳，绕过浏览器与 CDN 缓存。
 * 头像、头图上传成功后都要走这一步，避免看到旧图。
 */
export const appendCacheBust = (url: string): string => `${url}${url.includes('?') ? '&' : '?'}t=${Date.now()}`;
