const { Schema, model } = require('mongoose');

const ref = (name) => ({ type: Schema.Types.ObjectId, ref: name, required: true });
const text = { type: String, trim: true };
const requiredText = { ...text, required: true };
const options = { timestamps: true, versionKey: false };

const agentSchema = new Schema({ name: { ...requiredText, unique: true } }, options);

const userSchema = new Schema({
  firstName: requiredText,
  dob: Date,
  address: text,
  city: text,
  phone: text,
  state: text,
  zip: text,
  email: { ...text, lowercase: true },
  gender: text,
  userType: text,
}, options);
// Email alone is not unique in the data sheet, so identity is name + dob + email.
userSchema.index({ firstName: 1, dob: 1, email: 1 }, { unique: true });

const accountSchema = new Schema({ name: requiredText, userId: ref('User') }, options);
accountSchema.index({ userId: 1, name: 1 }, { unique: true });

const lobSchema = new Schema({ categoryName: { ...requiredText, unique: true } }, options);
const carrierSchema = new Schema({ companyName: { ...requiredText, unique: true } }, options);

const policySchema = new Schema({
  policyNumber: { ...requiredText, unique: true },
  startDate: { type: Date, required: true },
  endDate: { type: Date, required: true },
  policyType: text,
  premiumAmount: Number,
  categoryId: ref('Lob'),
  companyId: ref('Carrier'),
  userId: ref('User'),
  agentId: ref('Agent'),
  accountId: ref('Account'),
}, options);
policySchema.index({ userId: 1 });

const messageSchema = new Schema({
  jobId: { type: Schema.Types.ObjectId, required: true, unique: true },
  message: requiredText,
  scheduledFor: { type: Date, required: true },
}, options);

const scheduledMessageSchema = new Schema({
  message: requiredText,
  runAt: { type: Date, required: true },
  status: { type: String, enum: ['pending', 'done'], default: 'pending' },
  processedAt: Date,
}, options);
scheduledMessageSchema.index({ status: 1, runAt: 1 });

module.exports = {
  Agent: model('Agent', agentSchema),
  User: model('User', userSchema),
  Account: model('Account', accountSchema),
  Lob: model('Lob', lobSchema),
  Carrier: model('Carrier', carrierSchema),
  Policy: model('Policy', policySchema),
  Message: model('Message', messageSchema),
  ScheduledMessage: model('ScheduledMessage', scheduledMessageSchema),
};
