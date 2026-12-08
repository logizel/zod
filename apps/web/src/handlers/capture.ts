// Adapts the node:http-style res used by the moved handler functions
// (writeHead/end) to a capturable stand-in, so route handlers can
// invoke them and return the captured JSON as a web Response.

export interface CapturedResponse {
  status: number;
  headers: Record<string, string>;
  body: string;
}

export interface ResLike {
  writeHead: (status: number, headers: Record<string, string>) => void;
  end: (body?: string) => void;
}

export function createResCapture() {
  let status = 200;
  let headers: Record<string, string> = {};
  let body = '';
  const res: ResLike = {
    writeHead(statusCode, hdrs) {
      status = statusCode;
      headers = { ...headers, ...hdrs };
    },
    end(b?: string) {
      body = b ?? '';
    },
  };
  return {
    res,
    get: (): CapturedResponse => ({ status, headers, body }),
  };
}
