// Shared by the checkout page and the Worker, so the fee a customer sees is the fee they are charged.

// Fees in naira. null means "not set": checkout says the fee will be confirmed after the order.
const deliveryFees = { Lagos: null, otherStates: null };

// Add the shop address to offer free store pickup at checkout.
export const pickupAddress = '';

export const states = ['Abia', 'Abuja (FCT)', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa', 'Benue', 'Borno', 'Cross River', 'Delta', 'Ebonyi', 'Edo', 'Ekiti', 'Enugu', 'Gombe', 'Imo', 'Jigawa', 'Kaduna', 'Kano', 'Katsina', 'Kebbi', 'Kogi', 'Kwara', 'Lagos', 'Nasarawa', 'Niger', 'Ogun', 'Ondo', 'Osun', 'Oyo', 'Plateau', 'Rivers', 'Sokoto', 'Taraba', 'Yobe', 'Zamfara'];

export const deliveryFee = (method, state) => method === 'pickup' ? 0 : state === 'Lagos' ? deliveryFees.Lagos : deliveryFees.otherStates;
