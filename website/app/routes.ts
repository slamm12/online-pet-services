import { index, layout, route, type RouteConfig } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),

  // Customers, who have no login
  // The booking steps open over the shop's home page, which is routes/shop.tsx.
  layout("routes/shop.tsx", [
    route("book", "routes/book.tsx"),
    route("book/new", "routes/book.new.tsx"),
    route("book/call", "routes/book.call.tsx"),
    route("booking/:token", "routes/booking.tsx"),
    route("booking/:token/move/:visit", "routes/booking.move.tsx"),
  ]),

  // The preview and trial booking in Settings. It has no data of its own and saves nothing.
  route("try", "routes/try.tsx"),

  // Logging in
  route("request-demo", "routes/request-demo.tsx"),
  route("login", "routes/login.tsx"),
  route("logout", "routes/logout.tsx"),
  route("forgot-password", "routes/forgot-password.tsx"),
  route("welcome/:key", "routes/welcome.tsx"),
  route("new-password", "routes/new-password.tsx"),

  // Owners and staff. An administrator login cannot open these.
  layout("routes/staff.tsx", [
    route("branches", "routes/branches.tsx"),
    route("calendar/:branch", "routes/calendar.tsx", [
      route("add", "routes/calendar.add.tsx"),
    ]),
    route("calendar/:branch/block", "routes/calendar.block.tsx"),
    route("dashboard", "routes/dashboard.tsx"),
    route("bookings", "routes/bookings.tsx"),
    route("customers", "routes/customers.tsx"),
    route("customers/list.csv", "routes/customers.list.ts"),
    route("plan", "routes/your-plan.tsx"),
    route("messages", "routes/messages.tsx"),
    route("staff", "routes/team.tsx"),
    route("staff/:user", "routes/team.person.tsx"),
    route("settings/:branch/:tab?", "routes/settings.tsx"),
    route("check-in/:branch", "routes/desk.tsx"),
    route("requests/:branch", "routes/requests.tsx"),
    route("notifications", "routes/notifications.tsx"),
    route("pets/:pet", "routes/pet.tsx"),
    route("ready/:branch", "routes/ready.tsx"),
    route("visit/:id", "routes/visit.tsx"),
    route("visit/:id/:which", "routes/visit.photo.ts"),
    route("visit/:id/check-in", "routes/visit.check-in.tsx"),
    route("visit/:id/same-pet", "routes/visit.same.tsx"),
    route("visit/:id/move", "routes/visit.move.tsx"),
  ]),

  // The system administrator
  route("admin", "routes/admin.tsx", [
    index("routes/admin.shops.tsx"),
    route("shops/new", "routes/admin.new.tsx"),
    route("shops/:shop", "routes/admin.shop.tsx"),
    route("shops/:shop/contact", "routes/admin.contact.tsx"),
    route("shops/:shop/plan", "routes/admin.plan.tsx"),
    route("shops/:shop/users", "routes/admin.users.tsx"),
    route("shops/:shop/settings/:branch/:tab?", "routes/admin.settings.tsx"),
    route("messages/:id?", "routes/admin.messages.tsx"),
    route("default-plan", "routes/admin.default-plan.tsx"),
  ]),

  route("shop-icon/:shop/:file", "routes/shop-icon.ts"),
  route("webhooks/paymongo", "routes/webhooks.paymongo.ts"),
  route("*", "routes/not-found.tsx"),
] satisfies RouteConfig;
