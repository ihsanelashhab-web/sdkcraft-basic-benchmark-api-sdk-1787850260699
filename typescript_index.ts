import { z } from 'zod';

// Auto-generated SDK for SDKCraft Basic Benchmark API v1.0.0
// Do not edit manually

export interface RequestConfig {
  url: string;
  method: string;
  headers: Record<string, string>;
  body?: string;
}
export type RequestInterceptor = (config: RequestConfig) => RequestConfig | Promise<RequestConfig>;
export type ResponseInterceptor = (response: Response) => Response | Promise<Response>;

export class SDKError extends Error {
  readonly status: number;
  readonly body: unknown;
  readonly isRetryable: boolean;

  constructor(message: string, status: number, body: unknown, isRetryable = false) {
    super(message);
    this.name = "SDKError";
    this.status = status;
    this.body = body;
    this.isRetryable = isRetryable;
  }
}

// ---- Zod Schemas (Runtime Validation) ----

export const LoginRequestSchema = z.object({
  email: z.string(),
  password: z.string(),
});

export type LoginRequestValidated = z.infer<typeof LoginRequestSchema>;

export const AuthTokenSchema = z.object({
  accessToken: z.string(),
  tokenType: z.string(),
  expiresIn: z.number(),
});

export type AuthTokenValidated = z.infer<typeof AuthTokenSchema>;

export const UserSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  createdAt: z.string(),
});

export type UserValidated = z.infer<typeof UserSchema>;

export const TodoItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string().optional(),
  completed: z.boolean(),
  userId: z.string(),
  createdAt: z.string(),
  updatedAt: z.string().optional(),
});

export type TodoItemValidated = z.infer<typeof TodoItemSchema>;

export const TodoCreateInputSchema = z.object({
  title: z.string(),
  description: z.string().optional(),
});

export type TodoCreateInputValidated = z.infer<typeof TodoCreateInputSchema>;

export const TodoUpdateInputSchema = z.object({
  title: z.string().optional(),
  description: z.string().optional(),
  completed: z.boolean().optional(),
});

export type TodoUpdateInputValidated = z.infer<typeof TodoUpdateInputSchema>;

export const ApiErrorSchema = z.object({
  code: z.string(),
  message: z.string(),
  details: z.array(z.string()).optional(),
});

export type ApiErrorValidated = z.infer<typeof ApiErrorSchema>;

// ---- Models ----

export interface LoginRequest {
  email: string;
  password: string;
}

export interface AuthToken {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
}

export interface User {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export interface TodoItem {
  id: string;
  title: string;
  description?: string;
  completed: boolean;
  userId: string;
  createdAt: string;
  updatedAt?: string;
}

export interface TodoCreateInput {
  title: string;
  description?: string;
}

export interface TodoUpdateInput {
  title?: string;
  description?: string;
  completed?: boolean;
}

export interface ApiError {
  code: string;
  message: string;
  details?: string[];
}

export class Client {
  private baseUrl: string;
  private apiKey: string | null;
  private bearerToken: string | null;
  private customHeaders: Record<string, string>;
  private requestInterceptor?: RequestInterceptor;
  private responseInterceptor?: ResponseInterceptor;

  constructor(options?: {
    baseUrl?: string;
    apiKey?: string;
    bearerToken?: string;
    /** هيدرز ثابتة تتضاف لكل request (زي X-Tenant-Id, X-Client-Version, إلخ) */
    headers?: Record<string, string>;
    /** بتتنفذ قبل كل request، بتقدر تعدّل الـ url/method/headers/body (مفيدة لتوكنات بتتجدد، custom signing، logging) */
    requestInterceptor?: RequestInterceptor;
    /** بتتنفذ بعد كل response وقبل فحص res.ok (مفيدة لمعالجة أخطاء موحدة أو logging) */
    responseInterceptor?: ResponseInterceptor;
  }) {
    this.baseUrl = options?.baseUrl ?? "https://api.sdkcraft-benchmark.local/v1";
    this.apiKey = options?.apiKey ?? null;
    this.bearerToken = options?.bearerToken ?? null;
    this.customHeaders = options?.headers ?? {};
    this.requestInterceptor = options?.requestInterceptor;
    this.responseInterceptor = options?.responseInterceptor;
  }

  private async sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  private async parseErrorBody(res: Response): Promise<unknown> {
    try { return await res.json(); } catch { return undefined; }
  }

  private async request<T>(method: string, path: string, body?: Record<string, unknown>, params?: Record<string, string>, retries = 3, timeoutMs = 30000): Promise<T> {
    let url = this.baseUrl + path;
    if (params) {
      const query = new URLSearchParams(params).toString();
      if (query) url += "?" + query;
    }
    let headers: Record<string, string> = { "Content-Type": "application/json", ...this.customHeaders };
    if (this.apiKey) headers["X-API-Key"] = this.apiKey;
    if (this.bearerToken) headers["Authorization"] = "Bearer " + this.bearerToken;
    let requestBody = body ? JSON.stringify(body) : undefined;

    if (this.requestInterceptor) {
      const config = await this.requestInterceptor({ url, method, headers, body: requestBody });
      url = config.url;
      method = config.method;
      headers = config.headers;
      requestBody = config.body;
    }

    const isIdempotent = method === "GET";

    for (let attempt = 1; attempt <= retries; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        let res = await fetch(url, {
          method,
          headers,
          body: requestBody,
          signal: controller.signal,
        });
        clearTimeout(timer);

        if (this.responseInterceptor) {
          res = await this.responseInterceptor(res);
        }

        if (!res.ok) {
          const isRetryableStatus = res.status === 429 || res.status >= 500;
          const errorBody = await this.parseErrorBody(res);
          if (isIdempotent && isRetryableStatus && attempt < retries) {
            await this.sleep(attempt * 1000);
            continue;
          }
          throw new SDKError(`API Error ${res.status}: ${res.statusText}`, res.status, errorBody, isRetryableStatus);
        }

        if (res.status === 204) return undefined as unknown as T;
        return (await res.json()) as T;
      } catch (err) {
        clearTimeout(timer);
        if (err instanceof SDKError) throw err;
        const isAbort = err instanceof Error && err.name === "AbortError";
        if (isIdempotent && attempt < retries) {
          await this.sleep(attempt * 1000);
          continue;
        }
        if (isAbort) throw new SDKError("Request timed out", 0, undefined, false);
        throw err;
      }
    }
    throw new SDKError("Request failed after " + retries + " retries", 0, undefined, false);
  }

  /** Authenticate user and retrieve token */
  async loginUser(body?: LoginRequest): Promise<AuthToken> {
    const _result = await this.request<unknown>("POST", `/auth/login`, body as unknown as Record<string, unknown>);
    return AuthTokenSchema.parse(_result) as AuthToken;
  }

  /** Get current user profile */
  async getCurrentUser(): Promise<User> {
    const _result = await this.request<unknown>("GET", `/users/me`);
    return UserSchema.parse(_result) as User;
  }

  /** List all tasks for the authenticated user */
  async listTodos(params?: Record<string, string>): Promise<TodoItem[]> {
    const _result = await this.request<unknown>("GET", `/todos`, undefined, params);
    return z.array(TodoItemSchema).parse(_result) as TodoItem[];
  }

  /** Create a new task */
  async createTodo(body?: TodoCreateInput): Promise<TodoItem> {
    const _result = await this.request<unknown>("POST", `/todos`, body as unknown as Record<string, unknown>);
    return TodoItemSchema.parse(_result) as TodoItem;
  }

  /** Get a specific task by ID */
  async getTodoById(id: string): Promise<TodoItem> {
    const _result = await this.request<unknown>("GET", `/todos/${id}`);
    return TodoItemSchema.parse(_result) as TodoItem;
  }

  /** Update an existing task entirely */
  async updateTodo(id: string, body?: TodoUpdateInput): Promise<TodoItem> {
    const _result = await this.request<unknown>("PUT", `/todos/${id}`, body as unknown as Record<string, unknown>);
    return TodoItemSchema.parse(_result) as TodoItem;
  }

  /** Delete a task */
  async deleteTodo(id: string): Promise<unknown> {
    return this.request<unknown>("DELETE", `/todos/${id}`);
  }

}

/** Fetch all pages automatically */
export async function paginate<T>(fn: (page: number) => Promise<T[]>, maxPages = 10): Promise<T[]> {
  const results: T[] = [];
  for (let page = 1; page <= maxPages; page++) {
    const data = await fn(page);
    if (!data || data.length === 0) break;
    results.push(...data);
  }
  return results;
}

function buildAuthToken(): AuthToken {
  return {
    accessToken: "sample accessToken",
    tokenType: "sample tokenType",
    expiresIn: Math.round(Math.random() * 10000) / 100,
  };
}

function buildUser(): User {
  return {
    id: "mock-id-" + Math.random().toString(36).slice(2, 10),
    name: "Sample Name",
    email: "user@example.com",
    createdAt: "sample createdAt",
  };
}

function buildTodoItem(): TodoItem {
  return {
    id: "mock-id-" + Math.random().toString(36).slice(2, 10),
    title: "sample title",
    completed: Math.random() > 0.5,
    userId: "mock-id-" + Math.random().toString(36).slice(2, 10),
    createdAt: "sample createdAt",
  };
}

/**
 * MockClient — نفس واجهة Client بالضبط، لكن بيرجّع بيانات وهمية بدل الاتصال بالشبكة.
 * مفيد لتطوير الفرونت إند قبل جاهزية الـ backend، أو لكتابة اختبارات بدون سيرفر حقيقي.
 * الاستخدام: const client = new MockClient(); // نفس استدعاءات Client تمامًا
 */
export class MockClient {
  private latencyMs: number;

  constructor(options?: { latencyMs?: number }) {
    this.latencyMs = options?.latencyMs ?? 200;
  }

  /** Authenticate user and retrieve token (mock) */
  async loginUser(_body?: LoginRequest): Promise<AuthToken> {
    await new Promise(r => setTimeout(r, this.latencyMs));
    return buildAuthToken();
  }

  /** Get current user profile (mock) */
  async getCurrentUser(): Promise<User> {
    await new Promise(r => setTimeout(r, this.latencyMs));
    return buildUser();
  }

  /** List all tasks for the authenticated user (mock) */
  async listTodos(_params?: Record<string, string>): Promise<TodoItem[]> {
    await new Promise(r => setTimeout(r, this.latencyMs));
    return [buildTodoItem(), buildTodoItem(), buildTodoItem()];
  }

  /** Create a new task (mock) */
  async createTodo(_body?: TodoCreateInput): Promise<TodoItem> {
    await new Promise(r => setTimeout(r, this.latencyMs));
    return buildTodoItem();
  }

  /** Get a specific task by ID (mock) */
  async getTodoById(_id: string): Promise<TodoItem> {
    await new Promise(r => setTimeout(r, this.latencyMs));
    return buildTodoItem();
  }

  /** Update an existing task entirely (mock) */
  async updateTodo(_id: string, _body?: TodoUpdateInput): Promise<TodoItem> {
    await new Promise(r => setTimeout(r, this.latencyMs));
    return buildTodoItem();
  }

  /** Delete a task (mock) */
  async deleteTodo(_id: string): Promise<unknown> {
    await new Promise(r => setTimeout(r, this.latencyMs));
    return undefined as unknown as unknown;
  }

}
