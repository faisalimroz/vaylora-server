import mongoose from 'mongoose';

export const DEFAULT_NAV_MENUS = [
  { label: 'Blogs', href: '/blogs', order: 1, isActive: true },
  { label: 'Sneakers', href: '/shop?category=sneakers', order: 2, isActive: true },
  { label: 'Clothing', href: '/shop?category=clothing', order: 3, isActive: true },
  { label: 'Fragrance', href: '/shop?category=fragrance', order: 4, isActive: true },
  { label: 'Lifestyle', href: '/shop?category=lifestyle', order: 5, isActive: true },
  { label: 'The Boys Edit', href: '/shop?category=the-boys-edit', order: 6, isActive: true }
];

const navMenuItemSchema = new mongoose.Schema({
  label: {
    type: String,
    required: true,
    trim: true
  },
  href: {
    type: String,
    required: true,
    trim: true
  },
  order: {
    type: Number,
    default: 0
  },
  isActive: {
    type: Boolean,
    default: true
  }
}, { _id: true });

const siteSettingsSchema = new mongoose.Schema({
  freeDeliveryThreshold: {
    type: Number,
    default: 5000,
    min: 0
  },
  insideDhakaCharge: {
    type: Number,
    default: 100,
    min: 0
  },
  outsideDhakaCharge: {
    type: Number,
    default: 150,
    min: 0
  },
  freeDeliveryMessage: {
    type: String,
    default: 'Add ৳5,000 more for Free Delivery in Dhaka',
    trim: true
  },
  navMenus: {
    type: [navMenuItemSchema],
    default: () => DEFAULT_NAV_MENUS,
    validate: [
      (val) => !val || val.length <= 6,
      '{PATH} exceeds the limit of 6 navigation menu items'
    ]
  }
}, {
  timestamps: true
});

// Singleton helper: guarantees one settings document exists
siteSettingsSchema.statics.getSingleton = async function() {
  let settings = await this.findOne();
  if (!settings) {
    settings = await this.create({
      freeDeliveryThreshold: 5000,
      insideDhakaCharge: 100,
      outsideDhakaCharge: 150,
      freeDeliveryMessage: 'Add ৳5,000 more for Free Delivery in Dhaka',
      navMenus: DEFAULT_NAV_MENUS
    });
  } else if (!settings.navMenus || settings.navMenus.length === 0) {
    settings.navMenus = DEFAULT_NAV_MENUS;
    await settings.save();
  }
  return settings;
};

const SiteSettings = mongoose.model('SiteSettings', siteSettingsSchema);
export default SiteSettings;
