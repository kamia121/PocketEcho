# Script Name: run_all.R
# Author: Kurt Hu (kuhu@mcw.edu)
# Date: 2026-12-18
# Description: Orchestrates the PocketEcho MIMIC A4C validation analysis.
#
# Usage: Rscript validation/R/run_all.R [--steps 1,2] [--from 1]
#   Step 0 (select_camera_subset.R) runs only when named, before filming.

args <- commandArgs(trailingOnly = TRUE)
steps <- list(
  "0" = c("Select camera subset", "select_camera_subset.R"),
  "1" = c("Agreement metrics", "run_pe_validation.R"),
  "2" = c("Figures and tables", "make_pe_figures_tables.R")
)
chosen <- c("1", "2")
if ("--steps" %in% args) chosen <- strsplit(args[which(args == "--steps") + 1], ",")[[1]]
if ("--from" %in% args) chosen <- chosen[as.integer(chosen) >= as.integer(args[which(args == "--from") + 1])]

#' Run one step in a child environment with a timing banner.
#'
#' @param num Step number.
#' @param label Step label.
#' @param path Script file name under validation/R.
#' @return Invisibly NULL.
run_step <- function(num, label, path) {
  cat(sprintf("\n==== Step %s: %s ====\n", num, label))
  t0 <- proc.time()
  env <- new.env(parent = globalenv())
  sys.source(here::here("validation", "R", path), envir = env)
  # Step scripts run their main block only from Rscript, so call it here.
  local({
    exprs <- parse(here::here("validation", "R", path))
    main <- Filter(function(e) is.call(e) && identical(e[[1]], as.name("if")) &&
                     grepl("globalenv", deparse(e[[2]])[1]), as.list(exprs))
    for (m in main) eval(m[[3]], envir = env)
  })
  cat(sprintf("Step %s finished in %.1f s\n", num, (proc.time() - t0)[["elapsed"]]))
  invisible(NULL)
}

for (s in chosen) run_step(s, steps[[s]][1], steps[[s]][2])
