import './admin.js'; // bootstraps firebase-admin AND the global region — see the file

export { scanCustomer } from './scan.js';
export { setStaffRole, removeStaff } from './staff.js';
export { redeemReward, voidStamp } from './rewards.js';
export { joinMerchant } from './join.js';
export { merchantDashboard } from './dashboard.js';
export { exportMyData, deleteMyAccount } from './gdpr.js';
export { rotateIdentityCode } from './identity.js';
export { requestReview, askRegulars } from './reviews.js';
