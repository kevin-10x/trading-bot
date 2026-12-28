import { initTRPC } from '@trpc/server';
import superjson from 'superjson';
const t=initTRPC.create({ transformer:superjson,allowOutsideOfServer:true });
export const createRouter=t.router;
export const publicQuery=t.procedure;
