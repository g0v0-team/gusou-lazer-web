import { api } from './client';

interface MultipartOptions {
  /** 文件字段名，默认 content */
  field?: string;
  /** 显式文件名；缺省时浏览器按 File.name 推断 */
  fileName?: string;
}

/**
 * 走共享 axios 实例的 multipart 上传。
 * 不手写 Content-Type：共享实例的请求拦截器会在 FormData 时移除默认 application/json，
 * 由浏览器补上带 boundary 的 multipart/form-data，
 * 同时自动获得 Authorization / X-UUID / x-api-version 与 401 刷新队列。
 */
export const postMultipart = async <T>(url: string, file: File | Blob, options: MultipartOptions = {}): Promise<T> => {
  const { field = 'content', fileName } = options;
  const formData = new FormData();

  if (fileName) {
    formData.append(field, file, fileName);
  } else {
    formData.append(field, file);
  }

  const response = await api.post<T>(url, formData);
  return response.data;
};
