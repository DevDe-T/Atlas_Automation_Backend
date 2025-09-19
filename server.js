// server.js
const express = require('express');
const cors = require('cors');
const PORT = 3000;
const puppeteer = require('puppeteer-core');

const app = express();
app.use(cors({
  origin: 'https://atlas-automation-app.netlify.app',
  credentials: true // only if you're using cookies or sessions
}));

app.use(express.json());

// const chromiumPath = puppeteer.executablePath(); // OR your manual path
app.get('/checkStatus', async (req, res) => {
  let browser;
  try {
    browser = await puppeteer.launch({
      headless: false,
      executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--start-maximized', '--ignore-certificate-errors'],
      defaultViewport: null,
      ignoreHTTPSErrors: true
    });

    const page = await browser.newPage();

    await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/115.0.0.0 Safari/537.36');

    await page.goto('https://planetexl.exlservice.com/ATLAS/Pages/ApplyLeave.aspx', {
      waitUntil: 'networkidle2',
      timeout: 30000,
    });

    const iframeElement = await page.waitForSelector('#MSOPageViewerWebPart_WebPartWPQ2', { timeout: 15000 });
    if (!iframeElement) throw new Error('Iframe element not found');

    const frame = await iframeElement.contentFrame();
    if (!frame) throw new Error('Could not get iframe content frame');

    await frame.waitForSelector('#ctl00_MainPlaceHolder_UcApplyLeave1_gvBalance tr', { timeout: 15000 });

    // Scrape leave balances with new Function string workaround
    const leaveBalances = await frame.evaluate(new Function(`
      var rows = document.querySelectorAll('#ctl00_MainPlaceHolder_UcApplyLeave1_gvBalance tr');
      var balances = {};
      if (rows.length <= 1) return balances;

      for (var i = 1; i < rows.length; i++) {
        var cells = rows[i].querySelectorAll('td');
        if (cells.length === 2) {
          var leaveType = cells[0].innerText.trim();
          var balanceText = cells[1].innerText.trim();
          var numericBalance = parseFloat(balanceText.replace(/[^0-9.-]+/g, ""));
          balances[leaveType] = isNaN(numericBalance) ? balanceText : numericBalance;
        }
      }

      return balances;
    `));

    res.json({ success: true, data: leaveBalances });
  } catch (err) {
    console.error('Error in /checkStatus:', err);
    res.status(500).json({ success: false, message: 'Failed to fetch leave balances', error: err.message });
  } finally {
    if (browser) await browser.close();
  }
});



app.post('/ytSearch', async (req, res) => {
  const { searchkey } = req.body;
  const searchTerm = searchkey || 'Nodejs';

  let browser;

  try {
    browser = await puppeteer.launch({
      headless: false,
      executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--start-maximized',
        '--ignore-certificate-errors',
      ],
      defaultViewport: null,
      ignoreHTTPSErrors: true
    });

    const page = await browser.newPage();

    // Set user-agent to mimic real browser
    await page.setUserAgent(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/115.0.0.0 Safari/537.36'
    );

    await page.goto('https://www.youtube.com', {
      waitUntil: 'domcontentloaded',
      timeout: 30000
    });

    // Skip consent popup (can fail silently)
    try {
      const consentSelector = 'button[aria-label="Agree to the use of cookies and other data for the purposes described"]';
      await page.waitForSelector(consentSelector, { timeout: 5000 });
      await page.click(consentSelector);
      await new Promise(r => setTimeout(r, 1000));
    } catch (e) {
      console.log('Consent popup not found or skipped.');
    }

    // Search input
    const searchInputSelector = 'input[name="search_query"]';
    await page.waitForSelector(searchInputSelector, { visible: true, timeout: 10000 });
    await page.click(searchInputSelector);
    await page.type(searchInputSelector, searchTerm, { delay: 100 });
    await page.keyboard.press('Enter');

    // Wait for search results
    await page.waitForSelector('a#video-title', { visible: true, timeout: 20000 });
    await new Promise(r => setTimeout(r, 2000));

    // Use a serializable function via new Function()
    const result = await page.evaluate(new Function(`
      var items = [];
      var videos = document.querySelectorAll('a#video-title');
      for (var i = 0; i < Math.min(videos.length, 5); i++) {
        var video = videos[i];
        var title = video && video.textContent ? video.textContent.trim() : '';
        var url = video && video.href ? video.href : '';
        items.push({
          num: i + 1,
          res: title,
          url: url
        });
      }
      return items;
    `));

    res.status(200).json({ result });

  } catch (err) {
    console.error('YouTube search error:', err);
    res.status(500).json({ error: 'Search failed', message: err.message });
  } finally {
    if (browser) await browser.close();
  }
});


app.post('/applyLeave', async (req, res) => {
  const { fromDate } = req.body;
  if (!fromDate) {
    return res.status(400).json({ success: false, message: 'fromDate is required' });
  }

  const fromDay = new Date(fromDate + 'T00:00:00').getDate();
  let browser;

  try {
    browser = await puppeteer.launch({
      headless: false,
      executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--start-maximized', '--ignore-certificate-errors'],
      defaultViewport: null,
      ignoreHTTPSErrors: true,
    });

    const page = await browser.newPage();

    await page.goto('https://planetexl.exlservice.com/ATLAS/Pages/ViewAttendance.aspx', {
      waitUntil: 'networkidle2',
      timeout: 30000,
    });

    // Wait for the iframe
    const iframeElement = await page.waitForSelector('#MSOPageViewerWebPart_WebPartWPQ2', { timeout: 15000 });
    const frame = await iframeElement.contentFrame();
    if (!frame) throw new Error('Could not access iframe content');

    // Open the date picker
    await frame.click('#ctl00_MainPlaceHolder_ImgFromDate');

    // Wait for the calendar popup
    await frame.waitForSelector('#ctl00_MainPlaceHolder_CalendarExtender1_container', {
      visible: true,
      timeout: 5000,
    });

    // Use serializable function to click calendar date
    await frame.evaluate(new Function(`
      var targetDay = '${fromDay}';
      var dayElems = Array.prototype.slice.call(document.querySelectorAll('div[id*="_day_"]'));
      var target = dayElems.find(function(el) {
        return el.textContent.trim() === targetDay;
      });
      if (target) target.click();
    `));

    // Wait briefly
    await new Promise(resolve => setTimeout(resolve, 500));

    // Click "View"
    await frame.click('#ctl00_MainPlaceHolder_btnView');

    // Wait for attendance table
    await frame.waitForSelector('#ctl00_MainPlaceHolder_grdTeamattendence', { timeout: 10000 });

    // Get dates
    const dates = await frame.evaluate(new Function(`
      var ths = document.querySelectorAll('tr.LockHeader th:not(:first-child)');
      var result = [];
      for (var i = 0; i < ths.length; i++) {
        result.push(ths[i].innerText.trim());
      }
      return result;
    `));

    // Get attendance statuses
    const attendanceList = await frame.evaluate(new Function(`
      var rows = document.querySelectorAll('tr.trbg0');
      if (rows.length === 0) return [];
      var cells = rows[0].querySelectorAll('td');
      var dataCells = Array.prototype.slice.call(cells, 1);
      var result = [];

      for (var i = 0; i < dataCells.length; i++) {
        var text = dataCells[i].innerText.replace(/\\n/g, ' ').trim().toLowerCase();
        if (text.includes('present')) result.push('Present');
        else if (text.includes('weekly off')) result.push('Weekly Off');
        else if (text.includes('oh')) result.push('OH');
        else result.push(text || 'N/A');
      }

      return result;
    `));

    // Combine dates with statuses
    const attendance = dates.map((date, i) => ({
      date,
      status: attendanceList[i] || 'N/A',
    }));

    res.json({ success: true, attendance });

  } catch (err) {
    console.error('Error in /applyLeave:', err);
    res.status(500).json({ success: false, message: 'Failed to apply leave', error: err.message });
  } finally {
    if (browser) await browser.close();
  }
});






app.get('/', (req, res) => {
  res.send('Hello World');
});

app.listen(PORT, () => {
  console.log(`🚀 Server running at http://localhost:${PORT}`);
});
