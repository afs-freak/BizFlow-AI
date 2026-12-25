import {z} from 'zod';
const str=z.string().trim().min(1);
const date=z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const ids=z.array(str).default([]);
export const schemas={
 customers:z.object({name:str,contact:z.string().default(''),email:z.string().default(''),status:z.enum(['Active','Prospect','Archived']).default('Active')}),
 employees:z.object({name:str,email:str,title:str}),
 projects:z.object({name:str,description:z.string().default(''),customerId:z.string().nullable().optional(),status:z.enum(['Planning','Active','Completed']).default('Planning'),progress:z.number().int().min(0).max(100).default(0),deadline:date.nullable().optional(),memberIds:ids}),
 tasks:z.object({name:str,projectId:str,status:z.enum(['To do','In progress','Done']).default('To do'),priority:z.enum(['Low','Medium','High']).default('Medium'),deadline:date.nullable().optional(),assigneeIds:ids}),
 invoices:z.object({number:str,customerId:str,projectId:z.string().nullable().optional(),amount:z.number().int().positive(),status:z.enum(['Unpaid','Partial','Paid']).default('Unpaid'),issuedDate:date,dueDate:date.nullable().optional()}),
 interactions:z.object({customerId:str,note:str,date}),
 business:z.object({name:str,currency:z.enum(['USD','EUR','GBP','INR']),logo:z.string().nullable().optional(),remindersEnabled:z.boolean().optional(),taskNotificationsEnabled:z.boolean().optional(),paymentNotificationsEnabled:z.boolean().optional()})
};
export function parseEntity(key,input){const schema=schemas[key];if(!schema)throw new Error('Unknown entity');return schema.parse(input);}
export function parsePayment(input){return z.object({amount:z.number().int().positive(),date,reference:z.string().optional()}).parse(input);}
