import mongoose from 'mongoose';

export const DEFAULT_NAV_MENUS = [
  { label: 'Blogs', href: '/blogs', order: 1, isActive: true },
  { label: 'Sarees', href: '/shop?category=sarees', order: 2, isActive: true },
  { label: 'Clothes', href: '/shop?category=clothes', order: 3, isActive: true },
  { label: 'New In', href: '/shop?sort=newest', order: 4, isActive: true },
  { label: 'Shoes', href: '/shop?category=shoes', order: 5, isActive: true },
  { label: 'Unstiched', href: '/shop?category=unstiched', order: 6, isActive: true }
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
  } else if (!settings.navMenus || settings.navMenus.length === 0 || settings.navMenus.some(m => m.label === 'Sneakers' || m.label === 'The Boys Edit')) {
    settings.navMenus = DEFAULT_NAV_MENUS;
    await settings.save();
  }
  return settings;
};

const SiteSettings = mongoose.model('SiteSettings', siteSettingsSchema);
export default SiteSettings;
