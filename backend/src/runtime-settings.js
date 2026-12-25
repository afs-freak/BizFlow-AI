import {z} from 'zod';
const settings=z.object({
 PORT:z.coerce.number().int().min(1).max(65535).default(4000),
 DATA_MODE:z.enum(['demo','database']).default('demo'),
 DATABASE_URL:z.string().optional(),
 MONGODB_URI:z.string().optional(),
 REDIS_URL:z.string().optional()
});
export function parseRuntimeSettings(env){
 const result=settings.parse(env);
 if(result.DATA_MODE==='database'){
  for(const key of ['DATABASE_URL','MONGODB_URI','REDIS_URL']){
   if(!result[key]?.trim())throw new Error(key+' is required in database mode');
  }
 }
 return {port:result.PORT,mode:result.DATA_MODE};
}
