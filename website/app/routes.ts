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

  // Logging in
  route("login", "routes/login.tsx"),
  route("logout", "routes/logout.tsx"),
  route("forgot-password", "routes/forgot-password.tsx"),
  route("welcome/:key", "routes/welcome.tsx"),
  route("new-password", "routes/new-password.tsx"),

  // Owners and staff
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
    route("staff", "routes/team.tsx"),
    route("staff/:user", "routes/team.person.tsx"),
    route("settings/:branch/:tab?", "routes/settings.tsx"),
    route("check-in/:branch", "routes/desk.tsx"),
    route("requests/:branch", "routes/requests.tsx"),
    route("visit/:id", "routes/visit.tsx"),
    route("visit/:id/check-in", "routes/visit.check-in.tsx"),
    route("visit/:id/move", "routes/visit.move.tsx"),
  ]),

  route("webhooks/paymongo", "routes/webhooks.paymongo.ts"),
  route("*", "routes/not-found.tsx"),
] satisfies RouteConfig;
