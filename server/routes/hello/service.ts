import { AppError } from "../../libs/errors";

export async function greet(name = "World") {
  if (name.toLowerCase() === "error") throw new AppError("BAD_REQUEST"); // shows how a service fails
  return { message: `Hello ${name}` };
}
