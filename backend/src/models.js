import mongoose from 'mongoose';

const {Schema}=mongoose;
const options={timestamps:true,versionKey:false};

const user=new Schema({
  name:{type:String,required:true,trim:true},
  email:{type:String,required:true,unique:true,index:true,lowercase:true,trim:true},
  passwordHash:{type:String,required:true,select:false}
},options);

const customer=new Schema({name:{type:String,required:true,index:true},contact:String,email:{type:String,index:true},status:{type:String,enum:['Active','Prospect','Archived'],default:'Active'}},options);

const interaction=new Schema({
  customerId:{type:String,required:true,index:true},
  customer:{type:Schema.Types.ObjectId,ref:'customers',index:true},
  note:{type:String,required:true},
  date:String
},options);

const document=new Schema({name:{type:String,required:true},projectId:String,customerId:String,size:Number,text:String,content:String,embeddingModel:String,embeddingDimensions:Number,chunks:[{text:String,vector:[Number]}]},options);

const conversation=new Schema({messages:[Schema.Types.Mixed]},options);
const activity=new Schema({message:String,entity:String},options);

const schemas={
  users:user,
  customers:customer,
  interactions:interaction,
  documents:document,
  conversations:conversation,
  activities:activity
};

export function mongoModels() {
  return Object.fromEntries(
    Object.entries(schemas).map(([key,s])=>[
      key,
      mongoose.models[key]||mongoose.model(key,s)
    ])
  );
}

export async function connectMongo(uri){
  await mongoose.connect(uri);
}
