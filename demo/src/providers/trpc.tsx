import { createTRPCReact } from '@trpc/react-query';
import { httpBatchLink } from '@trpc/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fetchRequestHandler } from '@trpc/server/adapters/fetch';
import superjson from 'superjson';
import { demoRouter, type AppRouter } from '@/simulation/router';
import type { ReactNode } from 'react';
export const trpc=createTRPCReact<AppRouter>();
const queryClient=new QueryClient({defaultOptions:{queries:{retry:false}}});
const trpcClient=trpc.createClient({links:[httpBatchLink({url:'/api/trpc',transformer:superjson,fetch(input,init){
 // A standards Request is handled locally, without calling window.fetch or opening a connection.
 const req=new Request(new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url,location.origin),init);
 return fetchRequestHandler({endpoint:'/api/trpc',req,router:demoRouter,createContext:()=>({})});
}})]});
export function TRPCProvider({children}:{children:ReactNode}){return <trpc.Provider client={trpcClient} queryClient={queryClient}><QueryClientProvider client={queryClient}>{children}</QueryClientProvider></trpc.Provider>;}
