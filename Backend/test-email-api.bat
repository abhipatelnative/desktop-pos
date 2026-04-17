@echo off
echo Testing Booking Email API...
echo.

curl -X POST http://localhost:3002/api/send-booking-email ^
  -H "Content-Type: application/json" ^
  -d "{\"name\": \"John Doe\", \"email\": \"john.doe@example.com\", \"contact\": \"+1234567890\", \"whatsappNumber\": \"+1234567890\", \"address\": \"123 Main Street, City, State\", \"preferredMethod\": \"call\", \"properties\": [{\"name\": \"Standard Room\", \"checkInDate\": \"2024-12-25\"}, {\"name\": \"Deluxe Room\", \"checkInDate\": \"2024-12-26\"}], \"purposeOfBooking\": \"Family vacation\"}"

echo.
echo Test completed!
pause