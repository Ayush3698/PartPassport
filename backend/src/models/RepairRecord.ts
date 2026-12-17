import { Schema, model, type InferSchemaType } from 'mongoose';

export type BlockchainStatus = 'PENDING' | 'CONFIRMED' | 'FAILED';

const replacementPartSchema = new Schema(
  {
    partName: { type: String, required: true, trim: true },
    manufacturer: { type: String, default: '', trim: true },
    serialOrBatchNumber: { type: String, default: '', trim: true },
    warrantyDuration: { type: String, default: '', trim: true },
  },
  { _id: false }
);

const repairSchema = new Schema(
  {
    repairId: { type: String, required: true, unique: true, index: true, trim: true },
    vehicleId: { type: String, required: true, index: true, trim: true },

    repairDate: { type: Date, required: true },
    garageName: { type: String, required: true, trim: true },
    garageWalletAddress: { type: String, required: true, trim: true, lowercase: true },
    serviceDescription: { type: String, required: true, trim: true },

    replacementParts: {
      type: [replacementPartSchema],
      default: [],
      validate: {
        validator: (v: unknown[]) => Array.isArray(v) && v.length > 0,
        message: 'At least one replacement part is required.',
      },
    },

    laborCost: { type: Number, required: true, min: 0 },
    partsCost: { type: Number, required: true, min: 0 },
    totalCost: { type: Number, required: true, min: 0 },
    notes: { type: String, default: '', trim: true },

    // Hash & chain metadata (metadata is NOT part of the canonical hash)
    recordHash: { type: String, required: true, index: true },
    vehicleIdHash: { type: String, required: true, index: true },
    repairIdHash: { type: String, required: true, index: true },
    transactionHash: { type: String, default: '', trim: true },
    blockNumber: { type: Number, default: null },
    blockchainStatus: {
      type: String,
      enum: ['PENDING', 'CONFIRMED', 'FAILED'],
      default: 'PENDING',
      index: true,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  }
);

export type RepairDoc = InferSchemaType<typeof repairSchema> & {
  _id: unknown;
  createdAt: Date;
};

export const RepairModel = model('Repair', repairSchema);
