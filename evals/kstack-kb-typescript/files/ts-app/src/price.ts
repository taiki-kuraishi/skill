type Item = { price: number; quantity: number };

export const calcSubtotal = (args: { items: Item[] }) => {
  let subtotal = 0;
  for (const item of args.items) {
    subtotal += item.price * item.quantity;
  }
  return subtotal;
};
