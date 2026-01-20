import { test, expect } from '@playwright/test';

test('should handle login button click', async ({ page }) => {
  // Capture console logs and errors
  page.on('console', msg => console.log('Console log:', msg.text()));
  page.on('pageerror', error => console.log('Page error:', error.message));
  
  // Listen for dialog events (which might occur with the Chrome Identity API)
  page.on('dialog', async dialog => {
    console.log('Dialog type:', dialog.type());
    console.log('Dialog message:', dialog.message());
    await dialog.dismiss();
  });
  
  // Navigate to the dev server
  await page.goto('http://localhost:5173/sidepanel.html');
  
  // Wait for the page to load
  await page.waitForTimeout(5000);
  
  // Check if the login button exists
  const loginButton = await page.$('button');
  if (!loginButton) {
    console.log('Login button not found');
    return;
  }
  
  // Get the button text
  const buttonText = await loginButton.textContent();
  console.log('Button text:', buttonText);
  
  // Click the login button
  console.log('Clicking login button...');
  await loginButton.click();
  
  // Wait a bit to see if anything happens
  await page.waitForTimeout(5000);
  
  // Check if there are any error messages
  const errorMessages = await page.$('.text-red-500');
  if (errorMessages && errorMessages.length > 0) {
    const errorText = await errorMessages[0].textContent();
    console.log('Error message:', errorText);
  } else {
    console.log('No error messages found');
  }
  
  // Check if the button text changed (indicating loading state)
  const updatedButtonText = await loginButton.textContent();
  console.log('Updated button text:', updatedButtonText);
  
  // Take a screenshot
  await page.screenshot({ path: 'test-results/login-test-screenshot.png' });
  
  // Check if the page content changed
  const pageContent = await page.content();
  console.log('Page content length:', pageContent.length);
});