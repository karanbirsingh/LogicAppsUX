import type { HttpRequestOptions, IHttpClient } from '@microsoft/logic-apps-shared';
import axios from 'axios';

/**
 * HTTP client for connecting to the local StandardRuntimeHost.
 * The runtime runs on localhost:7071 and is proxied via Vite at /localRuntime
 *
 * Note: This client does NOT prepend any base URL. The services (StandardRunService, etc.)
 * are configured with baseUrl already including '/localRuntime/runtime/webhooks/workflow/api/management'.
 */
export class LocalRuntimeHttpClient implements IHttpClient {
  private _extraHeaders: Record<string, string>;

  constructor() {
    this._extraHeaders = {
      'x-ms-user-agent': 'LogicAppsDesigner/(host localruntime)',
    };
  }

  dispose(): void {}

  async get<ReturnType>(options: HttpRequestOptions<unknown>): Promise<ReturnType> {
    const requestUrl = this.getRequestUrl(options);
    console.log('[LocalRuntimeHttpClient] GET', requestUrl);
    const response = await axios.get(requestUrl, {
      headers: {
        ...this._extraHeaders,
        ...options.headers,
      },
    });
    console.log('[LocalRuntimeHttpClient] GET response:', response.status, response.data);
    return this.parseResponse(response, options);
  }

  async post<ReturnType, BodyType>(options: HttpRequestOptions<BodyType>): Promise<ReturnType> {
    const requestUrl = this.getRequestUrl(options);
    try {
      const response = await axios.post(requestUrl, options.content, {
        headers: {
          ...this._extraHeaders,
          ...options.headers,
          'Content-Type': 'application/json',
        },
      });
      return this.parseResponse(response, options);
    } catch (error: any) {
      throw error?.response?.data ?? error;
    }
  }

  async put<ReturnType, BodyType>(options: HttpRequestOptions<BodyType>): Promise<ReturnType> {
    const requestUrl = this.getRequestUrl(options);
    const response = await axios.put(requestUrl, options.content, {
      headers: {
        ...this._extraHeaders,
        ...options.headers,
        'Content-Type': 'application/json',
      },
    });
    return this.parseResponse(response, options);
  }

  async patch<ReturnType, BodyType>(options: HttpRequestOptions<BodyType>): Promise<ReturnType> {
    const requestUrl = this.getRequestUrl(options);
    const response = await axios.patch(requestUrl, options.content, {
      headers: {
        ...this._extraHeaders,
        ...options.headers,
        'Content-Type': 'application/json',
      },
    });
    return this.parseResponse(response, options);
  }

  async delete<ReturnType>(options: HttpRequestOptions<unknown>): Promise<ReturnType> {
    const requestUrl = this.getRequestUrl(options);
    const response = await axios.delete(requestUrl, {
      headers: {
        ...this._extraHeaders,
        ...options.headers,
      },
    });
    return this.parseResponse(response, options);
  }

  private getRequestUrl(options: HttpRequestOptions<unknown>): string {
    const { uri, queryParameters } = options;
    let queryString = '';

    if (queryParameters) {
      for (const queryKey of Object.keys(queryParameters)) {
        queryString += `${encodeURIComponent(queryKey)}=${encodeURIComponent(queryParameters[queryKey])}&`;
      }
      queryString = queryString.substring(0, queryString.length - 1);
    }

    const uriPath = queryString ? `${uri}?${queryString}` : uri;

    // Return the URI as-is - the services already include the full path with /localRuntime prefix
    return uriPath;
  }

  private parseResponse(response: any, options: HttpRequestOptions<any>) {
    if (options?.returnHeaders) {
      return {
        responseHeaders: response?.headers,
        ...response.data,
      };
    }
    return response.data;
  }
}
