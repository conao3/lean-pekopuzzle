import { dispatchLogicRequest, type LogicWorkerRequest } from "./logicDispatch.ts";

export type { LogicWorkerRequest, LogicWorkerResponse } from "./logicDispatch.ts";

export interface LogicWorkerErrorResponse {
  id: number;
  kind: "error";
  error: string;
}

self.addEventListener("message", (e: MessageEvent<LogicWorkerRequest>) => {
  try {
    self.postMessage(dispatchLogicRequest(e.data));
  } catch (err) {
    const id = typeof e.data?.id === "number" ? e.data.id : -1;
    const error = err instanceof Error ? err.message : String(err);
    const res: LogicWorkerErrorResponse = { id, kind: "error", error };
    self.postMessage(res);
  }
});
