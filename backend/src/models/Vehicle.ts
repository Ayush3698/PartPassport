import { Schema, model, type InferSchemaType } from 'mongoose';

const vehicleSchema = new Schema(
  {
    vehicleId: { type: String, required: true, unique: true, index: true, trim: true },
    vehicleMake: { type: String, required: true, trim: true },
    vehicleModel: { type: String, required: true, trim: true },
    manufacturingYear: { type: Number, required: true, min: 1900, max: 2100 },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  }
);

export type VehicleDoc = InferSchemaType<typeof vehicleSchema> & {
  _id: unknown;
  createdAt: Date;
};

export const VehicleModel = model('Vehicle', vehicleSchema);
