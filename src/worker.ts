/// <reference types="vite/client" />
import {createQueryEngine} from './query';
import type {Query} from './types';

const engine = createQueryEngine({base:import.meta.env.BASE_URL+'data/'});
const active = new Map<number,AbortController>();
self.onmessage = async (event:MessageEvent<{id:number;query:Query}|{cancel:number}>) => {
  if ('cancel' in event.data) {active.get(event.data.cancel)?.abort();return;}
  const {id,query} = event.data;
  if (!Number.isSafeInteger(id)) return;
  active.get(id)?.abort();
  const controller = new AbortController();
  active.set(id,controller);
  try {
    const result = await engine.run(query,controller.signal);
    if (active.get(id)===controller && !controller.signal.aborted) self.postMessage({id,result});
  } catch (error) {
    if (active.get(id)===controller && !controller.signal.aborted)
      self.postMessage({id,error:error instanceof Error ? error.message : 'Dataset query failed.'});
  } finally {if (active.get(id)===controller) active.delete(id);}
};
