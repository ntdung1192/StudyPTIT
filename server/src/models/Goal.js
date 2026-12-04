import mongoose from 'mongoose';

// Một việc cần làm nằm bên trong mục tiêu (nhúng), không cần _id riêng.
const goalItemSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    done: { type: Boolean, default: false },
  },
  { _id: false }
);

const goalSchema = new mongoose.Schema(
  {
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, trim: true, maxlength: 2000, default: null },
    dueAt: { type: Date, default: null },
    items: { type: [goalItemSchema], default: [] },
    progress: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
      required: true,
      validate: Number.isInteger,
    },
  },
  { timestamps: true, collection: 'goals' }
);

goalSchema.index({ ownerId: 1, dueAt: 1 });

// Mục tiêu có danh sách việc thì tiến độ tự tính: số việc đã xong / tổng số việc.
// Mục tiêu chưa có việc nào giữ nguyên tiến độ nhập tay như trước.
goalSchema.pre('validate', function syncProgressFromItems() {
  if (this.items.length === 0) return;
  const doneCount = this.items.filter((item) => item.done).length;
  this.progress = Math.round((doneCount / this.items.length) * 100);
});

export const Goal = mongoose.models.Goal || mongoose.model('Goal', goalSchema);
