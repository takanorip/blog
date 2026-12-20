import syntaxHighlight from "@11ty/eleventy-plugin-syntaxhighlight";
import pluginRss from "@11ty/eleventy-plugin-rss";
import { format } from "date-fns";
import removeMd from "remove-markdown";
import embedTwitter from "eleventy-plugin-embed-twitter";
import UpgradeHelper from "@11ty/eleventy-upgrade-help";
import _groupBy from "lodash.groupby";
import _uniq from "lodash.uniq";
import { markdownLibrary } from "./lib/renderMarkdown.mjs";

const bodyText = (md) => {
  const text = removeMd(md);
  return text.replace(/\[\[toc\]\]/g, "").replace(/\r?\n/g, "");
};

export default function (eleventyConfig) {
  eleventyConfig.addLayoutAlias("blog", "layouts/blog.njk");
  eleventyConfig.addPassthroughCopy("src/img");
  eleventyConfig.addPassthroughCopy("src/css");
  eleventyConfig.addPassthroughCopy("src/js");
  eleventyConfig.addPlugin(syntaxHighlight);
  eleventyConfig.addPlugin(pluginRss);
  eleventyConfig.addPlugin(embedTwitter, {
    cacheText: true,
  });
  eleventyConfig.setDataDeepMerge(true);
  eleventyConfig.addPreprocessor("drafts", "*", (data) => {
    if (data.draft && process.env.ELEVENTY_RUN_MODE === "build") {
      return false;
    }
  });
  eleventyConfig.addNunjucksFilter("dateFormat", (value) => {
    return value instanceof Date ? format(value, "yyyy-MM-dd") : "";
  });
  eleventyConfig.setLibrary("md", markdownLibrary);
  eleventyConfig.addCollection("algolia", (collection) =>
    collection.getFilteredByTags("blog").map((item) => {
      const body = bodyText(item.rawInput);
      return {
        id: item.fileSlug,
        objectID: item.fileSlug,
        url: item.url,
        body: body,
        excerpt: body.substring(0, 79) + "...",
        title: item.data.title,
        createdAt: format(item.date, "yyyy-MM-dd"),
      };
    }),
  );
  eleventyConfig.addPlugin(UpgradeHelper);
  eleventyConfig.addCollection("postsGroupedByYear", (collection) => {
    const posts = collection.getFilteredByTags("blog");
    return _groupBy(posts, (item) => new Date(item.data.date).getFullYear());
  });
  eleventyConfig.addCollection("postsYears", (collection) => {
    const posts = collection.getFilteredByTags("blog");
    const years = _uniq(
      posts.map((item) => new Date(item.data.date).getFullYear()),
    );
    const sortedYears = years.sort((a, b) => b - a);
    return sortedYears;
  });

  return {
    templateFormats: ["md", "njk", "html", "liquid"],
    markdownTemplateEngine: "liquid",
    htmlTemplateEngine: "njk",
    dir: {
      input: "src",
      includes: "_includes",
      data: "_data",
      output: "_site",
    },
  };
}